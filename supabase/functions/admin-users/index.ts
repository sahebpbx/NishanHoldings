// Creating, promoting and deactivating users. Only an active super admin may call this.
import { z } from 'npm:zod@4.6.7'
import { caller, cors, json, serviceClient } from '../_shared/auth.ts'

const role = z.enum(['super_admin', 'admin', 'driver'])
const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), email: z.email(), password: z.string().min(12), fullName: z.string().min(1), role, driverId: z.uuid().nullish() }),
  z.object({ action: z.literal('set_role'), userId: z.uuid(), role }),
  z.object({ action: z.literal('set_active'), userId: z.uuid(), active: z.boolean() }),
])

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const user = await caller(req)
  if (user?.role !== 'super_admin') return json({ message: 'Only a super admin can manage users' }, 403)

  const parsed = body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ message: 'Check the details and try again. Passwords need 12 characters.' }, 400)
  const input = parsed.data
  const admin = serviceClient()

  if (input.action === 'create') {
    const { data, error } = await admin.auth.admin.createUser({
      email: input.email, password: input.password, email_confirm: true, user_metadata: { full_name: input.fullName },
    })
    if (error) return json({ message: error.message }, 400)
    const update = await admin.from('profiles').update({ role: input.role, active: true, full_name: input.fullName }).eq('id', data.user.id)
    if (update.error) return json({ message: update.error.message }, 400)
    if (input.driverId) {
      const link = await admin.from('drivers').update({ profile_id: data.user.id }).eq('id', input.driverId).is('profile_id', null)
      if (link.error) return json({ message: link.error.message }, 400)
    }
    return json({ id: data.user.id })
  }

  const patch = input.action === 'set_role' ? { role: input.role } : { active: input.active }
  // The database refuses to remove the last super admin
  const { error } = await admin.from('profiles').update(patch).eq('id', input.userId)
  return error ? json({ message: error.message }, 400) : json({ ok: true })
})
