// Builds the local demo database from the same migration files Supabase receives.
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import type { Query, Row } from './types'
import type { SeedDriver } from '../../seed/seed'

export async function openLocalDb(dataDir?: string) {
  // Flushing after every read makes the app slow, so reads don't wait; writes call persist()
  return PGlite.create({ dataDir, relaxedDurability: true, extensions: { btree_gist, pgcrypto } })
}

/** Resolves once everything written so far is in IndexedDB, so a reload cannot lose it. */
export async function persist(db: PGlite) {
  await db.fs?.syncToFs()
}

export async function migrate(db: PGlite, shim: string, migrations: string[]) {
  await db.exec(shim)
  await db.exec('create schema if not exists extensions; set search_path = public, extensions;')
  for (const sql of migrations) await db.exec(sql)
}

export type Runner = Pick<PGlite, 'query'>

const ident = (name: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Invalid identifier: ${name}`)
  return `"${name}"`
}

export async function selectRows<T>(db: Runner, table: string, q: Query = {}): Promise<T[]> {
  const params: unknown[] = []
  const where: string[] = []
  const bind = (value: unknown) => `$${params.push(value)}`
  for (const [col, value] of Object.entries(q.eq ?? {}))
    where.push(value === null ? `${ident(col)} is null` : `${ident(col)} = ${bind(value)}`)
  for (const [col, values] of Object.entries(q.in ?? {}))
    where.push(values.length ? `${ident(col)} in (${values.map(bind).join(',')})` : 'false')
  for (const [col, value] of Object.entries(q.gte ?? {})) where.push(`${ident(col)} >= ${bind(value)}`)
  for (const [col, value] of Object.entries(q.lte ?? {})) where.push(`${ident(col)} <= ${bind(value)}`)
  let sql = `select * from public.${ident(table)}`
  if (where.length) sql += ` where ${where.join(' and ')}`
  if (q.order) sql += ` order by ${ident(q.order.column)} ${q.order.ascending === false ? 'desc' : 'asc'}`
  if (q.limit) sql += ` limit ${Math.trunc(q.limit)}`
  const res = await db.query<{ r: T }>(`select to_jsonb(q) as r from (${sql}) q`, params)
  return res.rows.map((row) => row.r)
}

export async function insertRow<T>(db: Runner, table: string, row: Row): Promise<T> {
  const cols = Object.keys(row).filter((k) => row[k] !== undefined)
  const res = await db.query<{ r: T }>(
    `with x as (insert into public.${ident(table)} (${cols.map(ident).join(',')})
     values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning *) select to_jsonb(x) as r from x`,
    cols.map((c) => row[c]),
  )
  return res.rows[0].r
}

export async function updateRow<T>(db: Runner, table: string, id: string | number, patch: Row, key = 'id'): Promise<T> {
  const cols = Object.keys(patch).filter((k) => patch[k] !== undefined)
  const res = await db.query<{ r: T }>(
    `with x as (update public.${ident(table)} set ${cols.map((c, i) => `${ident(c)} = $${i + 1}`).join(',')}
     where ${ident(key)} = $${cols.length + 1} returning *) select to_jsonb(x) as r from x`,
    [...cols.map((c) => patch[c]), id],
  )
  if (!res.rows.length) throw new Error('Record not found, or you do not have access to it')
  return res.rows[0].r
}

export async function deleteRow(db: Runner, table: string, id: string, key = 'id') {
  const res = await db.query(`delete from public.${ident(table)} where ${ident(key)} = $1 returning 1`, [id])
  if (!res.rows.length) throw new Error('Record not found, or you do not have access to it')
}

export async function callFunction<T>(db: Runner, fn: string, args: Row): Promise<T> {
  const names = Object.keys(args).filter((k) => args[k] !== undefined)
  const list = names.map((n, i) => `${ident(n)} => $${i + 1}`).join(', ')
  const res = await db.query<{ r: T }>(`select to_jsonb(public.${ident(fn)}(${list})) as r`, names.map((n) => args[n]))
  return res.rows[0].r
}

export async function createLocalUser(db: Runner, email: string, password: string, fullName: string) {
  const res = await db.query<{ id: string }>(
    `insert into auth.users (email, encrypted_password, raw_user_meta_data)
     values (lower($1), extensions.crypt($2, extensions.gen_salt('bf', 6)), jsonb_build_object('full_name', $3::text)) returning id`,
    [email, password, fullName],
  )
  return res.rows[0].id
}

/** Runs a callback as a signed-in user so row level security applies, as it would on Supabase. */
export function asUser<T>(db: PGlite, userId: string | null, run: (tx: Runner) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ''])
    await tx.exec(userId ? 'set local role authenticated' : 'set local role anon')
    return run(tx)
  }) as Promise<T>
}

export function localSeedDriver(db: Runner): SeedDriver {
  return {
    insert: (table, row) => insertRow(db, table, row),
    update: (table, id, patch) => updateRow(db, table, id, patch),
    select: (table, q) => selectRows(db, table, q),
    remove: (table, id, key) => deleteRow(db, table, id, key),
    rpc: (fn, args) => callFunction(db, fn, args),
    async createUser({ email, password, fullName }) {
      const found = await db.query<{ id: string }>('select id from auth.users where email = lower($1)', [email])
      return found.rows[0]?.id ?? createLocalUser(db, email, password, fullName)
    },
  }
}
