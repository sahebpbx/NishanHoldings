// Local demo mode: a real Postgres (PGlite) in the browser running the Supabase migrations.
// Not a security boundary: it exists so the app can be built and demonstrated without a server.
import type { PGlite } from '@electric-sql/pglite'
import shim from '../../../supabase/local/shim.sql?raw'
import { DEMO_EMAILS, seed } from '../../seed/seed'
import { DEMO_PASSWORDS } from '../../config/demo'
import {
  asUser, callFunction, createLocalUser, deleteRow, insertRow, localSeedDriver, migrate, openLocalDb,
  selectRows, updateRow, type Runner, persist } from './localDb'
import type { Backend, Bucket, Row, Session } from './types'

const migrationFiles = import.meta.glob('../../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const migrations = Object.keys(migrationFiles).sort().map((k) => migrationFiles[k])

const hash = (text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

const KEYS = { session: 'haul.session', generation: 'haul.generation', seededOn: 'haul.seededOn' }

export function createLocalBackend(): Backend {
  const listeners = new Set<() => void>()
  const urls = new Map<string, string>()
  const schema = hash(shim + migrations.join(''))
  const dataName = () => `haul-${schema}-${localStorage.getItem(KEYS.generation) ?? '0'}`
  let ready: Promise<PGlite> | undefined

  const boot = async () => {
    const db = await openLocalDb(`idb://${dataName()}`)
    const exists = await db.query<{ t: string | null }>(`select to_regclass('public.seed_registry')::text as t`)
    if (!exists.rows[0].t) await migrate(db, shim, migrations)
    else await db.exec('set search_path = public, extensions;')
    const users = await db.query<{ n: number }>('select count(*)::int as n from loads')
    if (users.rows[0].n === 0) {
      // One transaction: fast, and an interrupted first run leaves nothing half-seeded
      await db.transaction((tx) => seed(localSeedDriver(tx), DEMO_PASSWORDS))
      await persist(db)
      localStorage.setItem(KEYS.seededOn, new Date().toLocaleDateString('en-CA'))
    }
    return db
  }
  const database = () => (ready ??= boot())

  const session = (): Session | null => {
    const raw = localStorage.getItem(KEYS.session)
    return raw ? (JSON.parse(raw) as Session) : null
  }
  const setSession = (value: Session | null) => {
    if (value) localStorage.setItem(KEYS.session, JSON.stringify(value))
    else localStorage.removeItem(KEYS.session)
    listeners.forEach((l) => l())
  }
  const run = async <T,>(work: (tx: Runner) => Promise<T>) => asUser(await database(), session()?.userId ?? null, work)

  /** For anything that changes data: don't report success until it would survive a reload */
  const durably = async <T,>(work: Promise<T>) => {
    const result = await work
    await persist(await database())
    return result
  }

  const requireSuperAdmin = async () => {
    const allowed = await run((tx) => callFunction<boolean>(tx, 'is_super_admin', {}))
    if (!allowed) throw new Error('Only a super admin can manage users')
  }

  async function adminUsers(body: Row) {
    await requireSuperAdmin()
    const db = await database()
    switch (body.action) {
      case 'create': {
        const password = String(body.password)
        if (password.length < 12) throw new Error('Password must be at least 12 characters')
        const existing = await db.query('select 1 from auth.users where email = lower($1)', [body.email])
        if (existing.rows.length) throw new Error('A user with that email already exists')
        const id = await createLocalUser(db, String(body.email), password, String(body.fullName))
        await updateRow(db, 'profiles', id, { role: body.role, active: true })
        if (body.driverId) await updateRow(db, 'drivers', String(body.driverId), { profile_id: id })
        return { id }
      }
      case 'set_role':
        await updateRow(db, 'profiles', String(body.userId), { role: body.role })
        return { ok: true }
      case 'set_active':
        await updateRow(db, 'profiles', String(body.userId), { active: body.active })
        return { ok: true }
      default:
        throw new Error('Unknown action')
    }
  }

  return {
    mode: 'local',
    demoAccounts: [
      { label: 'Owner', email: DEMO_EMAILS.superAdmin, password: DEMO_PASSWORDS.superAdmin },
      { label: 'Dispatcher', email: DEMO_EMAILS.admin, password: DEMO_PASSWORDS.admin },
    ],
    list: (table, query) => run((tx) => selectRows(tx, table, query)),
    insert: (table, row) => durably(run((tx) => insertRow(tx, table, row))),
    update: (table, id, patch, key) => durably(run((tx) => updateRow(tx, table, id, patch, key))),
    remove: (table, id) => durably(run((tx) => deleteRow(tx, table, id))),
    rpc: (fn, args) => durably(run((tx) => callFunction(tx, fn, args))),

    async getSession() {
      await database()
      const current = session()
      if (!current) return null
      // A reset database invalidates old sessions
      const rows = await selectRows(await database(), 'profiles', { eq: { id: current.userId, active: true } })
      if (!rows.length) localStorage.removeItem(KEYS.session)
      return rows.length ? current : null
    },
    onAuthChange(callback) {
      listeners.add(callback)
      return () => listeners.delete(callback)
    },
    async signIn(email, password) {
      const db = await database()
      const res = await db.query<{ id: string; email: string; active: boolean }>(
        `select u.id, u.email, p.active from auth.users u join profiles p on p.id = u.id
         where u.email = lower($1) and u.encrypted_password = extensions.crypt($2, u.encrypted_password)`,
        [email, password],
      )
      const user = res.rows[0]
      if (!user) throw new Error('Invalid login credentials')
      if (!user.active) throw new Error('This account has been deactivated')
      setSession({ userId: user.id, email: user.email })
    },
    async signOut() {
      setSession(null)
    },
    async requestPasswordReset(email) {
      const db = await database()
      const res = await db.query<{ id: string; email: string }>('select id, email from auth.users where email = lower($1)', [email])
      if (res.rows[0]) sessionStorage.setItem('haul.recovery', JSON.stringify({ userId: res.rows[0].id, email: res.rows[0].email }))
    },
    async updatePassword(password) {
      const target = session() ?? (JSON.parse(sessionStorage.getItem('haul.recovery') ?? 'null') as Session | null)
      if (!target) throw new Error('This reset link has expired. Request a new one.')
      const db = await database()
      await db.query(`update auth.users set encrypted_password = extensions.crypt($1, extensions.gen_salt('bf', 6)) where id = $2`, [password, target.userId])
      await persist(db)
      sessionStorage.removeItem('haul.recovery')
    },

    async upload(bucket: Bucket, path, file) {
      const data = new Uint8Array(await file.arrayBuffer())
      await durably(run((tx) => tx.query('insert into storage.objects (bucket_id, name, mime_type, data) values ($1,$2,$3,$4)', [bucket, path, file.type, data])))
    },
    async fileUrl(bucket, path) {
      const key = `${bucket}/${path}`
      const cached = urls.get(key)
      if (cached) return cached
      const res = await run((tx) => tx.query<{ mime_type: string; data: Uint8Array<ArrayBuffer> }>(
        'select mime_type, data from storage.objects where bucket_id = $1 and name = $2', [bucket, path]))
      if (!res.rows[0]) throw new Error('File not found')
      const url = URL.createObjectURL(new Blob([res.rows[0].data], { type: res.rows[0].mime_type }))
      urls.set(key, url)
      return url
    },

    async invoke<T>(fn: string, body: Row) {
      if (fn === 'admin-users') return (await durably(adminUsers(body))) as T
      // Lets the tests (and a rehearsal) see what a failed reading looks like
      if (localStorage.getItem('haul.simulateReadingFailure')) return { error: 'service' } as T
      // There is no Edge Function locally, so there is no live slip reading
      return { error: 'not_configured' } as T
    },

    async resetDemo() {
      const old = dataName()
      const db = await database()
      await db.close()
      localStorage.setItem(KEYS.generation, String(Number(localStorage.getItem(KEYS.generation) ?? '0') + 1))
      localStorage.removeItem(KEYS.session)
      indexedDB.deleteDatabase(`/pglite/${old}`)
      location.assign('/login')
    },
    seededOn: () => localStorage.getItem(KEYS.seededOn),
  }
}
