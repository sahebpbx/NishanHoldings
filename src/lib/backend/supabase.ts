import { createClient, FunctionsHttpError } from '@supabase/supabase-js'
import type { Backend, Row, Session } from './types'

export function createSupabaseBackend(url: string, key: string): Backend {
  const client = createClient(url, key)
  const unwrap = <T,>({ data, error }: { data: unknown; error: { message: string } | null }) => {
    if (error) throw new Error(error.message)
    return data as T
  }
  const toSession = (s: { user: { id: string; email?: string } } | null): Session | null =>
    s ? { userId: s.user.id, email: s.user.email ?? '' } : null

  return {
    mode: 'supabase',
    async list<T>(table: string, q: Parameters<Backend['list']>[1] = {}) {
      let query = client.from(table).select('*')
      for (const [col, value] of Object.entries(q.eq ?? {}))
        query = value === null ? query.is(col, null) : query.eq(col, value as string)
      for (const [col, values] of Object.entries(q.in ?? {})) query = query.in(col, values as string[])
      for (const [col, value] of Object.entries(q.gte ?? {})) query = query.gte(col, value as string)
      for (const [col, value] of Object.entries(q.lte ?? {})) query = query.lte(col, value as string)
      if (q.order) query = query.order(q.order.column, { ascending: q.order.ascending !== false })
      if (q.limit) query = query.limit(q.limit)
      return unwrap<T[]>(await query)
    },
    insert: async (table, row) => unwrap(await client.from(table).insert(row).select().single()),
    update: async (table, id, patch, column = 'id') => unwrap(await client.from(table).update(patch).eq(column, id).select().single()),
    async remove(table, id) {
      unwrap(await client.from(table).delete().eq('id', id).select().single())
    },
    rpc: async (fn, args: Row) => unwrap(await client.rpc(fn, args)),
    async getSession() {
      return toSession((await client.auth.getSession()).data.session)
    },
    onAuthChange(callback) {
      const { data } = client.auth.onAuthStateChange((event) => {
        // Deferred: calling Supabase inside this callback can deadlock the auth client
        if (event !== 'TOKEN_REFRESHED') setTimeout(callback, 0)
      })
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      unwrap(await client.auth.signInWithPassword({ email, password }))
    },
    async signOut() {
      await client.auth.signOut()
    },
    async requestPasswordReset(email) {
      unwrap(await client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` }))
    },
    async updatePassword(password) {
      unwrap(await client.auth.updateUser({ password }))
    },
    async upload(bucket, path, file) {
      unwrap(await client.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false }))
    },
    async fileUrl(bucket, path) {
      return unwrap<{ signedUrl: string }>(await client.storage.from(bucket).createSignedUrl(path, 300)).signedUrl
    },
    async invoke<T>(fn: string, body: Row) {
      const { data, error } = await client.functions.invoke(fn, { body })
      if (error instanceof FunctionsHttpError) {
        const detail = await error.context.json().catch(() => null)
        throw new Error(detail?.message ?? error.message)
      }
      if (error) throw new Error(error.message)
      return data as T
    },
  }
}
