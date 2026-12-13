// Runs the real migrations and seed in PGlite. Every rule below is enforced by the database.
import { readFileSync, readdirSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { asUser, callFunction, insertRow, localSeedDriver, migrate, openLocalDb, selectRows, updateRow } from '../../src/lib/backend/localDb'
import { seed, type SeedDriver } from '../../src/seed/seed'
import type { Row } from '../../src/lib/backend/types'

let db: PGlite
let driver: SeedDriver
let admin: string, owner: string, driverUser: string

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
const passwords = { superAdmin: 'test-password-1', admin: 'test-password-2', driver: 'test-password-3' }

beforeAll(async () => {
  db = await openLocalDb()
  const files = readdirSync(new URL('../../supabase/migrations', import.meta.url)).sort()
  await migrate(db, read('supabase/local/shim.sql'), files.map((f) => read(`supabase/migrations/${f}`)))
  driver = localSeedDriver(db)
  await seed(driver, passwords)
  const id = async (email: string) => (await selectRows<Row>(db, 'profiles', { eq: { email } }))[0].id as string
  ;[owner, admin, driverUser] = await Promise.all(['superadmin', 'admin', 'driver'].map((n) => id(`${n}@example.com`)))
})

const rows = (table: string, q = {}) => selectRows<Row>(db, table, q)
const as = <T,>(user: string | null, run: Parameters<typeof asUser<T>>[2]) => asUser(db, user, run)

const newLoad = async (patch: Row = {}) => {
  const [client] = await rows('clients', { eq: { province: 'ON' }, limit: 1 })
  return {
    client_id: client.id, pickup_address: 'A', dest_address: 'B', price: 100, quantity: 3,
    scheduled_pickup: '2031-01-01T10:00:00Z', scheduled_delivery: '2031-01-01T12:00:00Z', ...patch,
  }
}

const create = (row: Row) => as(admin, (tx) => insertRow<Row>(tx, 'loads', row))

describe('seed', () => {
  it('creates the expected volume and is safe to run twice', async () => {
    const counts = async () =>
      Object.fromEntries(await Promise.all(['trucks', 'trailers', 'drivers', 'clients', 'vendors', 'loads', 'invoices', 'payments', 'pay_runs']
        .map(async (t) => [t, (await rows(t)).length])))
    const first = await counts()
    expect(first).toMatchObject({ trucks: 8, trailers: 6, drivers: 10, clients: 6, vendors: 5, pay_runs: 1 })
    expect(first.loads).toBeGreaterThanOrEqual(115)
    await seed(driver, passwords)
    expect(await counts()).toEqual(first)
  })

  it('does not delete data it did not create', async () => {
    const mine = await insertRow<Row>(db, 'vendors', { name: 'Hand-entered vendor' })
    await seed(driver, passwords)
    expect(await rows('vendors', { eq: { id: mine.id } })).toHaveLength(1)
  })

  it('has every status today', async () => {
    const res = await db.query<{ status: string }>(
      `select distinct status from loads where (scheduled_pickup at time zone 'America/Toronto')::date = (now() at time zone 'America/Toronto')::date`)
    expect(res.rows.map((r) => r.status).sort()).toEqual(
      ['assigned', 'cancelled', 'completed', 'invoiced', 'payment_received', 'unassigned', 'wip'])
  })
})

describe('loads', () => {
  it('copies tax from the destination province and computes totals', async () => {
    const load = await create(await newLoad())
    expect(load).toMatchObject({ tax_type: 'HST', tax_rate: 0.13, subtotal: 300, tax_amount: 39, total: 339, status: 'unassigned' })
    const west = await create(await newLoad({ dest_province: 'AB' }))
    expect(west).toMatchObject({ tax_type: 'GST', tax_amount: 15, total: 315 })
    await updateRow(db, 'tax_rates', 'ON', { rate: 0.2 }, 'province')
    expect((await rows('loads', { eq: { id: load.id } }))[0].total).toBe(339)
    await updateRow(db, 'tax_rates', 'ON', { rate: 0.13 }, 'province')
  })

  it('assigns with driver and truck, blocks illegal jumps and allows one step back', async () => {
    const [d] = await rows('drivers', { limit: 1 })
    const [t] = await rows('trucks', { limit: 1 })
    const load = await create(await newLoad({
      scheduled_pickup: '2032-01-01T10:00:00Z', scheduled_delivery: '2032-01-01T12:00:00Z' }))
    const move = (status: string, driverId: unknown = d.id, truckId: unknown = t.id) =>
      as(admin, (tx) => callFunction<Row>(tx, 'move_load', {
        p_load_id: load.id, p_status: status, p_driver_id: driverId, p_truck_id: truckId, p_trailer_id: null }))
    await expect(move('wip')).rejects.toThrow(/cannot move/)
    await expect(move('wip', null)).rejects.toThrow(/driver and a truck/)
    expect((await move('assigned')).status).toBe('assigned')
    await expect(move('completed')).rejects.toThrow(/cannot move/)
    expect((await move('wip')).actual_start).toBeTruthy()
    expect((await move('completed')).actual_finish).toBeTruthy()
    expect((await move('wip')).actual_finish).toBeNull()
    expect((await move('assigned')).actual_start).toBeNull()
    expect((await move('unassigned', null, null)).status).toBe('unassigned')
    await expect(move('invoiced')).rejects.toThrow()
    const history = await rows('load_status_history', { eq: { load_id: load.id } })
    expect(history.length).toBeGreaterThan(5)
    expect(history.at(-1)?.changed_by).toBe(admin)
  })

  it('refuses to double-book a driver, truck or trailer', async () => {
    const [d, d2] = await rows('drivers', { order: { column: 'full_name' } })
    const [t, t2] = await rows('trucks', { order: { column: 'unit_no' } })
    const [r] = await rows('trailers', { limit: 1 })
    const window = { scheduled_pickup: '2033-01-01T10:00:00Z', scheduled_delivery: '2033-01-01T12:00:00Z' }
    await insertRow(db, 'loads', await newLoad({ ...window, driver_id: d.id, truck_id: t.id, trailer_id: r.id }))
    const clash = async (patch: Row) => insertRow(db, 'loads', await newLoad({ ...window, ...patch }))
    await expect(clash({ driver_id: d.id, truck_id: t2.id })).rejects.toThrow(/loads_driver_overlap/)
    await expect(clash({ driver_id: d2.id, truck_id: t.id })).rejects.toThrow(/loads_truck_overlap/)
    await expect(clash({ driver_id: d2.id, truck_id: t2.id, trailer_id: r.id })).rejects.toThrow(/loads_trailer_overlap/)
  })
})

describe('money', () => {
  it('invoices a load once, takes part payments and marks loads paid', async () => {
    const [ready] = await rows('loads', { eq: { status: 'completed' }, limit: 1 })
    const args = { p_client_id: ready.client_id, p_period_start: '2026-01-01', p_period_end: '2030-01-01', p_load_ids: [ready.id] }
    const invoice = await as(admin, (tx) => callFunction<Row>(tx, 'create_invoice', args))
    expect(invoice.total).toBe(ready.total)
    await expect(as(admin, (tx) => callFunction(tx, 'create_invoice', args))).rejects.toThrow(/already be invoiced|completed/)
    await expect(as(admin, (tx) => updateRow(tx, 'loads', ready.id as string, { price: 1 }))).rejects.toThrow(/Void the invoice/)
    await expect(as(admin, (tx) => updateRow(tx, 'loads', ready.id as string, { status: 'completed' }))).rejects.toThrow(/Void/)
    const pay = (amount: number, cheque: string) => as(admin, (tx) => callFunction<Row>(tx, 'record_payment', {
      p_invoice_id: invoice.id, p_cheque_number: cheque, p_payment_date: '2026-12-01', p_amount: amount }))
    await expect(pay(Number(invoice.total) + 1, 'x')).rejects.toThrow(/more than the balance/)
    expect((await pay(1, 'a')).status).toBe('issued')
    await expect(as(admin, (tx) => callFunction(tx, 'void_invoice', { p_invoice_id: invoice.id, p_reason: 'x' }))).rejects.toThrow(/payment/)
    expect((await pay(Math.round((Number(invoice.total) - 1) * 100) / 100, 'b')).status).toBe('paid')
    expect((await rows('loads', { eq: { id: ready.id } }))[0].status).toBe('payment_received')
  })

  it('voiding releases loads for re-invoicing', async () => {
    const [ready] = await rows('loads', { eq: { status: 'completed' }, limit: 1 })
    const args = { p_client_id: ready.client_id, p_period_start: '2026-01-01', p_period_end: '2030-01-01', p_load_ids: [ready.id] }
    const invoice = await as(admin, (tx) => callFunction<Row>(tx, 'create_invoice', args))
    await as(admin, (tx) => callFunction(tx, 'void_invoice', { p_invoice_id: invoice.id, p_reason: 'typo' }))
    expect((await rows('loads', { eq: { id: ready.id } }))[0].status).toBe('completed')
    await as(admin, (tx) => callFunction(tx, 'create_invoice', args))
  })

  it('calculates gross pay for hourly and distance drivers and never pays a load twice', async () => {
    const run = await as(admin, (tx) => callFunction<Row>(tx, 'create_pay_run', { p_period_start: '2026-01-01', p_period_end: '2030-01-01' }))
    const items = await rows('pay_run_items', { eq: { pay_run_id: run.id } })
    for (const item of items) expect(item.amount).toBeCloseTo(Number(item.units) * Number(item.rate), 1)
    expect(new Set(items.map((i) => i.pay_type))).toEqual(new Set(['hourly', 'distance']))
    expect(Number(run.total)).toBeCloseTo(items.reduce((s, i) => s + Number(i.amount), 0), 2)
    await expect(as(admin, (tx) => callFunction(tx, 'create_pay_run', { p_period_start: '2026-01-01', p_period_end: '2030-01-01' })))
      .rejects.toThrow(/No unpaid/)
  })
})

describe('security', () => {
  it('gives anonymous requests nothing', async () => {
    for (const table of ['loads', 'clients', 'drivers', 'profiles', 'v_loads', 'seed_registry'])
      await expect(as(null, (tx) => selectRows(tx, table))).rejects.toThrow(/permission denied/)
    await expect(as(null, (tx) => insertRow(tx, 'vendors', { name: 'x' }))).rejects.toThrow(/permission denied/)
    await expect(as(null, (tx) => callFunction(tx, 'approve_pay_run', { p_pay_run_id: admin }))).rejects.toThrow(/permission denied/)
  })

  it('limits a driver to their own loads and read-only access', async () => {
    const [me] = await rows('drivers', { eq: { profile_id: driverUser } })
    const mine = await as(driverUser, (tx) => selectRows<Row>(tx, 'v_loads'))
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.every((l) => l.driver_id === me.id)).toBe(true)
    for (const table of ['clients', 'trucks', 'invoices', 'payments', 'pay_run_items'])
      expect(await as(driverUser, (tx) => selectRows(tx, table))).toHaveLength(0)
    expect(await as(driverUser, (tx) => selectRows(tx, 'drivers'))).toHaveLength(1)
    await expect(as(driverUser, (tx) => updateRow(tx, 'loads', mine[0].id as string, { notes: 'x' }))).rejects.toThrow()
    await expect(as(driverUser, (tx) => callFunction(tx, 'create_pay_run', { p_period_start: '2026-01-01', p_period_end: '2030-01-01' })))
      .rejects.toThrow(/administrator/)
  })

  it('does not let users change roles and keeps the last super admin', async () => {
    await expect(as(admin, (tx) => updateRow(tx, 'profiles', admin, { role: 'super_admin' }))).rejects.toThrow(/permission denied/)
    await expect(updateRow(db, 'profiles', owner, { role: 'admin' })).rejects.toThrow(/last super admin/)
    await expect(updateRow(db, 'profiles', owner, { active: false })).rejects.toThrow(/last super admin/)
  })

  it('keeps slips private and unchangeable', async () => {
    const put = `insert into storage.objects (bucket_id, name) values ('slips', 'a.png')`
    await as(admin, (tx) => tx.query(put))
    await expect(as(driverUser, (tx) => tx.query(`insert into storage.objects (bucket_id, name) values ('slips', 'b.png')`))).rejects.toThrow()
    expect((await as(driverUser, (tx) => tx.query('select * from storage.objects'))).rows).toHaveLength(0)
    const changed = await as(admin, (tx) => tx.query(`update storage.objects set name = 'z' returning 1`))
    expect(changed.rows).toHaveLength(0)
  })
})
