// Creates the demo users and data in the Supabase project from .env.local. Safe to run twice:
// it removes only the records it created before (tracked in seed_registry).
import { createClient } from '@supabase/supabase-js'
import type { Query, Row } from '../src/lib/backend/types'
import { DEMO_EMAILS, seed, type SeedDriver } from '../src/seed/seed'

try {
  process.loadEnvFile('.env.local')
} catch {
  console.error('.env.local not found. Copy .env.example to .env.local and fill it in.')
  process.exit(1)
}

const need = (name: string) => {
  const value = process.env[name]
  if (!value) {
    console.error(`Set ${name} in .env.local`)
    process.exit(1)
  }
  return value
}
const password = (name: string) => {
  const value = need(name)
  if (value.length < 12) {
    console.error(`${name} must be at least 12 characters`)
    process.exit(1)
  }
  return value
}

const url = need('VITE_SUPABASE_URL')
const client = createClient(url, need('SUPABASE_SECRET_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
const passwords = { superAdmin: password('SEED_SUPER_ADMIN_PASSWORD'), admin: password('SEED_ADMIN_PASSWORD'), driver: password('SEED_DRIVER_PASSWORD') }

const unwrap = <T>({ data, error }: { data: unknown; error: { message: string } | null }) => {
  if (error) throw new Error(error.message)
  return data as T
}

const driver: SeedDriver = {
  insert: async (table, row) => unwrap(await client.from(table).insert(row).select().single()),
  update: async (table, id, patch) => unwrap(await client.from(table).update(patch).eq('id', id).select().single()),
  async select<T>(table: string, q: Query = {}) {
    const rows: T[] = []
    // Page through results: the API returns at most 1000 rows at a time
    for (let from = 0; ; from += 1000) {
      let query = client.from(table).select('*')
      for (const [col, value] of Object.entries(q.eq ?? {})) query = query.eq(col, value as string)
      const page = unwrap<T[]>(await query.range(from, from + 999))
      rows.push(...page)
      if (page.length < 1000) return rows
    }
  },
  async remove(table, id, key = 'id') {
    unwrap(await client.from(table).delete().eq(key, id))
  },
  rpc: async (fn, args: Row) => unwrap(await client.rpc(fn, args)),
  async createUser({ email, password, fullName }) {
    const list = await client.auth.admin.listUsers({ perPage: 1000 })
    if (list.error) throw new Error(list.error.message)
    const existing = list.data.users.find((u) => u.email === email)
    if (existing) return existing.id
    const created = await client.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } })
    if (created.error) throw new Error(created.error.message)
    return created.data.user.id
  },
}

console.log(`Seeding ${url} …`)
await seed(driver, passwords)
console.log(`Done. Sign in as ${Object.values(DEMO_EMAILS).join(', ')} with the passwords from .env.local.`)
console.log('Existing users keep their current passwords.')
