import { Plus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useConfirm } from '@/components/app/confirm'
import { FormSheet, type FieldDef } from '@/components/app/FormSheet'
import { NativeSelect } from '@/components/app/NativeSelect'
import { Details, Loading, PageHeader, Panel } from '@/components/app/page'
import { Chip } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/features/auth/AuthProvider'
import { useCompany, useDrivers, useTaxRates } from '@/features/loads/data'
import { backend } from '@/lib/backend'
import type { Row } from '@/lib/backend/types'
import { formatPercent } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { Profile, Role, TaxRate } from '@/lib/types'

const ROLE_LABELS: Record<Role, string> = { super_admin: 'Super admin', admin: 'Admin', driver: 'Driver' }
const roleOptions = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))

function Company() {
  const company = useCompany()
  const rates = useTaxRates()
  const [editing, setEditing] = useState(false)
  const save = useAction((values: Row) => backend.update('company_settings', 1, values), { success: 'Settings saved' })
  if (!company) return <Loading />
  const fields: FieldDef[] = [
    { name: 'name', label: 'Company name', required: true, wide: true },
    { name: 'address', label: 'Address', wide: true },
    { name: 'city', label: 'City' },
    { name: 'province', label: 'Home province', type: 'select', required: true, options: rates.data?.map((r) => ({ value: r.province, label: r.name })) ?? [] },
    { name: 'postal_code', label: 'Postal code' },
    { name: 'phone', label: 'Phone', type: 'tel' },
    { name: 'email', label: 'Billing email', type: 'email' },
    { name: 'gst_hst_number', label: 'GST/HST number' },
    { name: 'timezone', label: 'Time zone', type: 'select', required: true, options: ['America/St_Johns', 'America/Halifax', 'America/Toronto', 'America/Winnipeg', 'America/Regina', 'America/Edmonton', 'America/Vancouver'].map((z) => ({ value: z, label: z.replace('America/', '').replace('_', ' ') })) },
    { name: 'distance_unit', label: 'Distance unit', type: 'select', required: true, options: [{ value: 'km', label: 'Kilometres' }, { value: 'mi', label: 'Miles' }] },
    { name: 'invoice_prefix', label: 'Invoice prefix', required: true },
    { name: 'payment_terms_days', label: 'Payment terms (days)', type: 'number', required: true },
  ]
  return (
    <Panel title="Company" actions={<Button variant="outline" onClick={() => setEditing(true)}>Edit</Button>}>
      <Details items={fields.map((f) => [f.label, String(company[f.name as keyof typeof company] ?? '')])} />
      <FormSheet open={editing} onOpenChange={setEditing} title="Company details" fields={fields} record={company} onSave={(v) => save.mutateAsync(v)} />
    </Panel>
  )
}

function RateRow({ rate }: { rate: TaxRate }) {
  const current = String(Math.round(rate.rate * 100_000) / 1000)
  const [value, setValue] = useState(current)
  const save = useAction(() => backend.update('tax_rates', rate.province, { rate: Math.round(Number(value) * 1000) / 100_000 }, 'province'), { success: `${rate.province} rate saved` })
  const invalid = !value || !(Number(value) >= 0 && Number(value) < 100)
  return (
    <TableRow>
      <TableCell className="font-medium">{rate.name}</TableCell>
      <TableCell>{rate.tax_type}</TableCell>
      <TableCell>{formatPercent(rate.rate)}</TableCell>
      <TableCell>
        <div className="flex justify-end gap-2">
          <Input aria-label={`${rate.name} rate in percent`} inputMode="decimal" className="w-24" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={invalid} />
          <Button size="sm" variant="outline" disabled={invalid || value === current || save.isPending} onClick={() => save.mutate(undefined)}>Save</Button>
        </div>
      </TableCell>
    </TableRow>
  )
}

function Taxes() {
  const rates = useTaxRates()
  return (
    <Panel title="GST/HST rates">
      <p className="text-muted-foreground mb-3 text-sm">A new load copies the rate for its destination province. Changing a rate never alters existing loads or invoices. Confirm rates with your accountant.</p>
      {rates.isLoading ? <Loading /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Province</TableHead><TableHead>Type</TableHead><TableHead>Current</TableHead><TableHead className="text-right">New rate (%)</TableHead></TableRow></TableHeader>
          <TableBody>{rates.data?.map((r) => <RateRow key={r.province} rate={r} />)}</TableBody>
        </Table>
      )}
    </Panel>
  )
}

function Users() {
  const { profile: me } = useAuth()
  const users = useList<Profile>('profiles', { order: { column: 'full_name' } })
  const drivers = useDrivers()
  const confirm = useConfirm()
  const [adding, setAdding] = useState<'user' | 'driver' | null>(null)
  const manage = useAction((body: Row) => backend.invoke('admin-users', body), { success: 'Users updated' })
  const unlinked = drivers.data?.filter((d) => !d.profile_id && !d.archived_at) ?? []
  const credentials: FieldDef[] = [
    { name: 'email', label: 'Email', type: 'email', required: true, wide: true },
    { name: 'password', label: 'Temporary password', type: 'password', required: true, wide: true, hint: 'At least 12 characters. The person can change it with “Forgot your password”.' },
  ]

  return (
    <Panel title="Users and roles" actions={
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setAdding('driver')} disabled={!unlinked.length}><UserPlus /> Promote a driver</Button>
        <Button onClick={() => setAdding('user')}><Plus /> Add user</Button>
      </div>
    }>
      {users.isLoading ? <Loading /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {users.data?.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.full_name}{u.id === me?.id && <span className="text-muted-foreground font-normal"> (you)</span>}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>
                  <NativeSelect aria-label={`Role for ${u.email}`} className="w-36" value={u.role} disabled={manage.isPending}
                    onChange={async (e) => {
                      const role = e.target.value as Role
                      if (await confirm({ title: `Make ${u.full_name} ${ROLE_LABELS[role].toLowerCase()}?`, description: 'Their access changes immediately.', action: 'Change role' }))
                        manage.mutate({ action: 'set_role', userId: u.id, role })
                    }}>
                    {roleOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </NativeSelect>
                </TableCell>
                <TableCell><Chip tone={u.active ? 'good' : 'neutral'}>{u.active ? 'Active' : 'Deactivated'}</Chip></TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="ghost" disabled={manage.isPending} onClick={async () => {
                    if (!u.active || await confirm({ title: `Deactivate ${u.full_name}?`, description: 'They can no longer sign in. Their history is kept.', action: 'Deactivate', destructive: true }))
                      manage.mutate({ action: 'set_active', userId: u.id, active: !u.active })
                  }}>{u.active ? 'Deactivate' : 'Reactivate'}</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <FormSheet open={adding === 'user'} onOpenChange={(o) => !o && setAdding(null)} title="Add user" saveLabel="Create user"
        fields={[{ name: 'fullName', label: 'Full name', required: true, wide: true }, ...credentials, { name: 'role', label: 'Role', type: 'select', required: true, default: 'admin', options: roleOptions }]}
        onSave={(v) => manage.mutateAsync({ ...v, action: 'create' })} />
      <FormSheet open={adding === 'driver'} onOpenChange={(o) => !o && setAdding(null)} title="Promote a driver to admin" saveLabel="Create admin login"
        description="Creates an admin login linked to the driver record."
        fields={[{ name: 'driverId', label: 'Driver', type: 'select', required: true, wide: true, options: unlinked.map((d) => ({ value: d.id, label: d.full_name })) }, ...credentials]}
        onSave={(v) => manage.mutateAsync({ ...v, action: 'create', role: 'admin', fullName: unlinked.find((d) => d.id === v.driverId)!.full_name })} />
    </Panel>
  )
}

export default function Settings() {
  const { profile } = useAuth()
  const owner = profile?.role === 'super_admin'
  return (
    <>
      <PageHeader title="Settings" description="Company details, tax rates and access." />
      <Tabs defaultValue="company">
        <TabsList><TabsTrigger value="company">Company</TabsTrigger><TabsTrigger value="tax">Tax rates</TabsTrigger>{owner && <TabsTrigger value="users">Users and roles</TabsTrigger>}</TabsList>
        <TabsContent value="company"><Company /></TabsContent>
        <TabsContent value="tax"><Taxes /></TabsContent>
        {owner && <TabsContent value="users"><Users /></TabsContent>}
      </Tabs>
    </>
  )
}
