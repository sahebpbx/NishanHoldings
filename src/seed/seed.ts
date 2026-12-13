// Fictional demo data. Used by the local demo database and by `npm run seed` against Supabase.
// Every date is relative to the moment the seed runs.
import type { Query, Row } from '../lib/backend/types'

export interface SeedDriver {
  insert<T>(table: string, row: Row): Promise<T>
  update<T>(table: string, id: string | number, patch: Row): Promise<T>
  select<T>(table: string, query?: Query): Promise<T[]>
  remove(table: string, id: string, key?: string): Promise<void>
  rpc<T>(fn: string, args: Row): Promise<T>
  createUser(user: { email: string; password: string; fullName: string }): Promise<string>
}

export interface SeedPasswords {
  superAdmin: string
  admin: string
  driver: string
}

export const DEMO_EMAILS = {
  superAdmin: 'superadmin@example.com',
  admin: 'admin@example.com',
  driver: 'driver@example.com',
}

type Id = { id: string }

const TZ = 'America/Toronto'
const offsetMs = (at: Date) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(at).map((p) => [p.type, p.value]),
  )
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
  return wall - Math.floor(at.getTime() / 1000) * 1000
}

/** Delete order: children before parents */
const WIPE_ORDER = [
  'pay_runs', 'payments', 'invoices', 'load_documents', 'loads', 'vendor_purchases', 'vendors',
  'client_contracts', 'clients', 'drivers', 'trailers', 'trucks',
]

export async function wipeSeed(db: SeedDriver) {
  const registry = await db.select<{ table_name: string; record_id: string }>('seed_registry')
  for (const table of WIPE_ORDER) {
    for (const entry of registry.filter((r) => r.table_name === table)) {
      // Invoice items and pay run items cascade from their parents
      await db.remove(table, entry.record_id).catch((error: Error) => {
        if (!/not found/i.test(error.message)) throw error
      })
    }
  }
  for (const entry of registry) await db.remove('seed_registry', entry.record_id, 'record_id')
}

export async function seed(db: SeedDriver, passwords: SeedPasswords, now = new Date()) {
  await wipeSeed(db)

  let state = 20260101
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)]

  const today = new Date(now.getTime() + offsetMs(now)).toISOString().slice(0, 10)
  const day = (offset: number) => {
    const d = new Date(`${today}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() + offset)
    return d.toISOString().slice(0, 10)
  }
  /** Company-local wall time to an instant */
  const at = (offset: number, hour: number, minute = 0) => {
    const guess = new Date(`${day(offset)}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`)
    return new Date(guess.getTime() - offsetMs(guess))
  }

  const add = async (table: string, row: Row) => {
    const saved = await db.insert<Id>(table, row)
    await db.insert('seed_registry', { table_name: table, record_id: saved.id })
    return saved
  }
  const track = (table: string, id: string) => db.insert('seed_registry', { table_name: table, record_id: id })

  // Users
  const superId = await db.createUser({ email: DEMO_EMAILS.superAdmin, password: passwords.superAdmin, fullName: 'Sam Demo (Owner)' })
  const adminId = await db.createUser({ email: DEMO_EMAILS.admin, password: passwords.admin, fullName: 'Alex Demo (Dispatch)' })
  const driverUserId = await db.createUser({ email: DEMO_EMAILS.driver, password: passwords.driver, fullName: 'Pat Testdriver' })
  await db.update('profiles', superId, { role: 'super_admin', active: true })
  await db.update('profiles', adminId, { role: 'admin', active: true })
  await db.update('profiles', driverUserId, { role: 'driver', active: true })

  await db.update('company_settings', 1, {
    name: 'Nishan Holdings LTD.', address: '100 Example Road', city: 'Brampton', province: 'ON',
    postal_code: 'A1A 1A1', phone: '905-555-0100', email: 'billing@example.com',
    gst_hst_number: '000000000 RT0001',
  })

  const trucks: Id[] = []
  const truckSpecs = [
    ['T-101', 'Tri-axle dump', 17, 12, 'active', 200, 140],
    ['T-102', 'Tri-axle dump', 17, 12, 'active', 160, 95],
    ['T-103', 'Tandem dump', 13, 9, 'active', 240, 180],
    ['T-104', 'Tractor', 36, 24, 'active', 120, 75],
    ['T-105', 'Tractor', 36, 24, 'active', 300, 22],
    ['T-106', 'Tri-axle dump', 17, 12, 'active', 90, 210],
    ['T-107', 'Tandem dump', 13, 9, 'maintenance', 45, 30],
    ['T-108', 'Quad-axle dump', 21, 15, 'active', 270, 160],
  ] as const
  for (const [i, [unit, type, load, capacity, status, insurance, inspection]] of truckSpecs.entries()) {
    trucks.push(await add('trucks', {
      unit_no: unit, plate: `DEMO ${101 + i}`, make: 'Generic', model: type === 'Tractor' ? 'HD Tractor' : 'HD Dump',
      year: 2018 + (i % 7), type, max_load_t: load, capacity_m3: capacity, status,
      insurance_expiry: day(insurance), inspection_expiry: day(inspection),
    }))
  }

  const trailers: Id[] = []
  const trailerTypes = ['End dump', 'End dump', 'Live bottom', 'Side dump', 'Pup trailer', 'Live bottom']
  for (const [i, type] of trailerTypes.entries()) {
    trailers.push(await add('trailers', {
      unit_no: `TR-20${i + 1}`, plate: `DEMO ${201 + i}`, type, max_load_t: type === 'Pup trailer' ? 16 : 30,
      capacity_m3: type === 'Pup trailer' ? 10 : 22, status: i === 5 ? 'maintenance' : 'active',
      insurance_expiry: day(110 + i * 30), inspection_expiry: day(i === 3 ? 18 : 75 + i * 25),
    }))
  }

  const driverNames = ['Pat Testdriver', 'Jordan Sample', 'Casey Placeholder', 'Morgan Demo', 'Riley Example',
    'Taylor Mockford', 'Jamie Fictive', 'Avery Testwell', 'Quinn Sampleton', 'Drew Demoson']
  const drivers: Id[] = []
  for (const [i, name] of driverNames.entries()) {
    drivers.push(await add('drivers', {
      full_name: name, profile_id: i === 0 ? driverUserId : null,
      date_of_birth: `${1968 + i * 3}-0${1 + (i % 9)}-1${i}`,
      address: `${10 + i} Sample Street, Brampton, ON`, phone: `905-555-01${10 + i}`,
      email: i === 0 ? DEMO_EMAILS.driver : `driver${i + 1}@example.com`,
      emergency_name: `Contact ${name.split(' ')[1]}`, emergency_phone: `905-555-02${10 + i}`,
      skills: i % 3 === 0 ? ['Tri-axle', 'Tractor-trailer', 'Live bottom'] : i % 3 === 1 ? ['Tri-axle'] : ['Tri-axle', 'Excess soil tracking'],
      licence_class: i % 3 === 1 ? 'DZ' : 'AZ', licence_expiry: day(i === 3 ? 12 : 200 + i * 40),
      pay_type: i % 2 === 0 ? 'hourly' : 'distance',
      pay_rate: i % 2 === 0 ? 28 + (i % 5) : 0.62 + (i % 4) * 0.03,
    }))
  }

  const clientSpecs = [
    ['Maple Sample Excavating Inc.', '1000001', 'Lee Sample', 'Mississauga', 'ON', 325],
    ['Example Ridge Developments Ltd.', '1000002', 'Noor Example', 'Vaughan', 'ON', 410],
    ['Placeholder Paving Co.', '1000003', 'Chris Placeholder', 'Hamilton', 'ON', 290],
    ['Demo Valley Aggregates Inc.', '1000004', 'Sky Demo', 'Milton', 'ON', 265],
    ['Testfield Civil Group', '1000005', 'Robin Testfield', 'Oshawa', 'ON', 380],
    ['Sample Prairie Contractors Ltd.', '1000006', 'Kai Prairie', 'Calgary', 'AB', 450],
  ] as const
  const clients: (Id & { province: string; price: number; city: string })[] = []
  for (const [i, [name, corp, contact, city, province, price]] of clientSpecs.entries()) {
    const client = await add('clients', {
      business_name: name, corporation_id: corp, contact_name: contact, city, province, default_price: price,
      email: `accounts${i + 1}@example.com`, phone: `416-555-01${20 + i}`, address: `${200 + i} Example Avenue`,
    })
    clients.push({ ...client, province, price, city })
    await add('client_contracts', {
      client_id: client.id, contract_number: `C-2026-0${i + 1}`, signed_date: day(-200 + i * 10),
      start_date: day(-190 + i * 10), end_date: day(i === 2 ? 25 : 170 + i * 10),
    })
  }

  const vendorSpecs = [
    ['Example Fleet Repair', 'truck_repair'], ['Sample Trailer Works', 'trailer_repair'],
    ['Demo Quick Lube', 'oil_change'], ['Placeholder Supply Depot', 'supplies'], ['Testway Tire & Service', 'truck_repair'],
  ] as const
  const items: Record<string, [string, number, number][]> = {
    truck_repair: [['Brake service', 1, 860], ['Hydraulic hose replacement', 2, 145], ['Tire replacement', 4, 520]],
    trailer_repair: [['Tailgate seal repair', 1, 310], ['Suspension air bag', 2, 265]],
    oil_change: [['Engine oil and filters', 1, 389]],
    supplies: [['Load blankets', 6, 74.5], ['Tarps', 2, 215]],
  }
  for (const [i, [name, category]] of vendorSpecs.entries()) {
    const vendor = await add('vendors', {
      name, category, contact_name: `Contact ${i + 1}`, phone: `289-555-01${30 + i}`, email: `vendor${i + 1}@example.com`,
    })
    for (let n = 0; n < 4; n++) {
      const [item, quantity, cost] = pick(items[category])
      await add('vendor_purchases', {
        vendor_id: vendor.id, category, item, quantity, unit_cost: cost, purchase_date: day(-Math.floor(random() * 85) - 1),
        truck_id: category === 'trailer_repair' ? null : pick(trucks).id,
        trailer_id: category === 'trailer_repair' ? pick(trailers).id : null,
      })
    }
  }

  const sites = ['Pit 4, 1200 Quarry Line', 'Lot 12, 85 Gravel Road', '40 Fill Site Drive', '715 Sample Industrial Way',
    '22 Example Crescent', 'Yard B, 300 Demo Parkway']
  const materials = [['Gravel (Granular A)', 1], ['Clean fill', 1], ['Topsoil', 0], ['Excess soil', 1], ['Crushed stone', 1], ['Sand', 0]] as const

  interface Plan {
    offset: number
    hour: number
    status: 'unassigned' | 'assigned' | 'wip' | 'completed' | 'cancelled'
    bill?: 'paid' | 'unpaid'
    crew?: number
    client: number
  }
  const plans: Plan[] = []
  // Past: about 92 loads. Old ones are paid, middle ones invoiced, recent ones ready to invoice.
  for (let n = 0; n < 92; n++) {
    const offset = -90 + Math.floor((n * 89) / 91)
    plans.push({
      offset, hour: 7 + (n % 3) * 3, status: 'completed', crew: n,
      client: Math.floor(random() * 6), bill: offset < -40 ? 'paid' : offset < -10 ? 'unpaid' : undefined,
    })
  }
  // Today: at least one load in every status, with drivers and trucks left free for the demo
  const todays: [Plan['status'], number, number?, Plan['bill']?][] = [
    ['completed', 6, 0, 'paid'], ['completed', 6, 1, 'unpaid'], ['completed', 7, 2], ['completed', 7, 3],
    ['wip', 9, 4], ['wip', 10, 5], ['assigned', 13, 6], ['assigned', 14, 8],
    ['unassigned', 14], ['unassigned', 15], ['unassigned', 16], ['cancelled', 11],
  ]
  todays.forEach(([status, hour, crew, bill], i) => plans.push({ offset: 0, hour, status, crew, bill, client: i % 6 }))
  for (let n = 0; n < 18; n++) {
    plans.push({
      offset: 1 + Math.floor((n * 13) / 17), hour: 7 + (n % 4) * 2,
      status: n % 3 === 0 ? 'unassigned' : 'assigned', crew: n + 3, client: n % 6,
    })
  }

  const usable = [0, 1, 2, 3, 4, 5, 7] // truck 7 is in maintenance
  const loads: (Id & Plan & { clientId: string })[] = []
  for (const plan of plans) {
    const client = clients[plan.client]
    const [material, weighed] = pick(materials)
    const start = at(plan.offset, plan.hour)
    const hours = 2
    const end = new Date(start.getTime() + hours * 3600_000)
    const crew = plan.status === 'unassigned' || plan.status === 'cancelled' ? undefined : plan.crew
    const truckIndex = crew === undefined ? undefined : usable[crew % usable.length]
    let actualStart: Date | null = null
    let actualFinish: Date | null = null
    if (plan.status === 'wip' || plan.status === 'completed') {
      // Never record work in the future, whatever time of day the seed runs
      const latest = now.getTime() - (plan.status === 'wip' ? 45 : 150) * 60_000
      actualStart = new Date(Math.min(start.getTime() + Math.floor(random() * 20) * 60_000, latest))
      if (plan.status === 'completed')
        actualFinish = new Date(Math.min(actualStart.getTime() + (1.5 + random() * 2) * 3600_000, now.getTime() - 60_000))
    }
    const load = await add('loads', {
      client_id: client.id,
      status: plan.status,
      pickup_address: `${pick(sites)}, ${client.city}`,
      pickup_province: client.province,
      dest_address: `${pick(sites)}, ${client.city}`,
      dest_province: client.province,
      scheduled_pickup: start.toISOString(),
      scheduled_delivery: end.toISOString(),
      actual_start: actualStart?.toISOString() ?? null,
      actual_finish: actualFinish?.toISOString() ?? null,
      material,
      weight: Math.round((weighed ? 11 + random() * 5 : 8 + random() * 4) * 10) / 10,
      quantity: 1 + Math.floor(random() * 4),
      distance: Math.round(18 + random() * 90),
      price: client.price,
      driver_id: crew === undefined ? null : drivers[crew % drivers.length].id,
      truck_id: truckIndex === undefined ? null : trucks[truckIndex].id,
      trailer_id: truckIndex === 3 ? trailers[0].id : truckIndex === 4 ? trailers[2].id : null,
      slip_number: plan.status === 'completed' ? String(48200 + loads.length) : null,
    })
    loads.push({ ...load, ...plan, clientId: client.id })

    const trail: [string | null, string, Date][] = [[null, 'unassigned', new Date(start.getTime() - 3 * 86400_000)]]
    if (crew !== undefined) trail.push(['unassigned', 'assigned', new Date(start.getTime() - 86400_000)])
    if (actualStart) trail.push(['assigned', 'wip', actualStart])
    if (actualFinish) trail.push(['wip', 'completed', actualFinish])
    if (plan.status === 'cancelled') trail.push(['unassigned', 'cancelled', new Date(start.getTime() - 86400_000)])
    for (const [from, to, changed] of trail) {
      await db.insert('load_status_history', {
        load_id: load.id, from_status: from, to_status: to, changed_by_name: 'Alex Demo (Dispatch)',
        changed_at: new Date(Math.min(changed.getTime(), now.getTime())).toISOString(),
      })
    }
  }

  // Invoices: one per client per 30-day block, so totals come from the database
  const groups = new Map<string, typeof loads>()
  for (const load of loads.filter((l) => l.bill)) {
    const key = `${load.clientId}|${load.bill}|${load.offset === 0 ? 'today' : Math.floor(load.offset / 30)}`
    groups.set(key, [...(groups.get(key) ?? []), load])
  }
  let cheque = 5521
  for (const group of groups.values()) {
    const offsets = group.map((l) => l.offset)
    const issued = Math.min(0, Math.max(...offsets) + 2)
    const invoice = await db.rpc<Id & { total: number }>('create_invoice', {
      p_client_id: group[0].clientId, p_period_start: day(Math.min(...offsets)), p_period_end: day(Math.max(...offsets)),
      p_load_ids: group.map((l) => l.id), p_issue_date: day(issued),
    })
    await track('invoices', invoice.id)
    if (group[0].bill === 'paid') {
      await db.rpc('record_payment', {
        p_invoice_id: invoice.id, p_cheque_number: String(cheque++), p_payment_date: day(Math.min(0, issued + 18)),
        p_amount: invoice.total,
      })
      for (const p of await db.select<Id>('payments', { eq: { invoice_id: invoice.id } })) await track('payments', p.id)
    }
  }

  const run = await db.rpc<Id>('create_pay_run', { p_period_start: day(-44), p_period_end: day(-31) })
  await track('pay_runs', run.id)
  await db.rpc('approve_pay_run', { p_pay_run_id: run.id })
}
