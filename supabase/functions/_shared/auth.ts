import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'

const key = (dictionary: string, legacy: string) => {
  const raw = Deno.env.get(dictionary)
  return raw ? (JSON.parse(raw).default as string) : Deno.env.get(legacy)!
}

export const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

export const serviceClient = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

/** Verifies the token with Supabase Auth and reads the caller's role from the database, never from the token metadata. */
export async function caller(req: Request): Promise<{ client: SupabaseClient; id: string; role: string } | null> {
  const authorization = req.headers.get('Authorization') ?? ''
  const client = createClient(Deno.env.get('SUPABASE_URL')!, key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })
  const { data, error } = await client.auth.getUser(authorization.replace(/^Bearer\s+/i, ''))
  if (error || !data.user) return null
  const { data: profile } = await client.from('profiles').select('role, active').eq('id', data.user.id).single()
  return profile?.active ? { client, id: data.user.id, role: profile.role } : null
}
