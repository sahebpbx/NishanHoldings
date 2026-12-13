import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { DataTable, type Column } from '@/components/app/DataTable'
import { FormSheet, type FieldDef } from '@/components/app/FormSheet'
import { Details, EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Chip } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { useCompany, useDrivers, useLoads } from '@/features/loads/data'
import { backend } from '@/lib/backend'
import type { Row } from '@/lib/backend/types'
import { age, formatDate, formatMoney } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { Driver, Profile } from '@/lib/types'
import { ArchiveActions, ExpiryChip, LoadHistory, ShowArchived, titleCase } from './shared'

const useDriverFields = (): FieldDef[] => {
  const unit = useCompany()?.distance_unit ?? 'km'
  return [
    { name: 'full_name', label: 'Full name', required: true },
    { name: 'date_of_birth', label: 'Date of birth', type: 'date' },
    { name: 'phone', label: 'Phone', type: 'tel' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'address', label: 'Address', wide: true },
    { name: 'emergency_name', label: 'Emergency contact' },
    { name: 'emergency_phone', label: 'Emergency phone', type: 'tel' },
    { name: 'licence_class', label: 'Licence class' },
    { name: 'licence_expiry', label: 'Licence expiry', type: 'date' },
    { name: 'skills', label: 'Skills', type: 'tags', wide: true, hint: 'Separate with commas' },
    { name: 'pay_type', label: 'Pay type', type: 'select', required: true, options: [{ value: 'hourly', label: 'Hourly' }, { value: 'distance', label: `Per ${unit}` }] },
    { name: 'pay_rate', label: 'Pay rate ($)', type: 'number', required: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: [{ value: 'active', label: 'Active' }, { value: 'on_leave', label: 'On leave' }, { value: 'inactive', label: 'Inactive' }] },
  ]
}
const payLabel = (d: Driver, unit: string) => `${formatMoney(d.pay_rate)} / ${d.pay_type === 'hourly' ? 'hour' : unit}`

export function DriversPage() {
  const drivers = useDrivers()
  const fields = useDriverFields()
  const unit = useCompany()?.distance_unit ?? 'km'
  const [adding, setAdding] = useState(false)
  const [archived, setArchived] = useState(false)
  const navigate = useNavigate()
  const create = useAction((values: Row) => backend.insert('drivers', values), { success: 'Driver added' })
  const columns: Column<Driver>[] = [
    { header: 'Name', value: (d) => d.full_name, cell: (d) => <span className="font-medium">{d.full_name}</span> },
    { header: 'Age', value: (d) => age(d.date_of_birth), align: 'right' },
    { header: 'Phone', value: (d) => d.phone },
    { header: 'Licence', value: (d) => d.licence_class },
    { header: 'Licence expiry', value: (d) => d.licence_expiry, cell: (d) => <ExpiryChip date={d.licence_expiry} /> },
    { header: 'Pay', value: (d) => d.pay_rate, cell: (d) => payLabel(d, unit) },
    { header: 'Status', value: (d) => d.status, cell: (d) => <Chip tone={d.status === 'active' ? 'good' : 'neutral'}>{titleCase(d.status)}</Chip> },
  ]
  return (
    <>
      <PageHeader title="Drivers" description="Contacts, licences and pay rates." actions={<Button onClick={() => setAdding(true)}><Plus /> Add driver</Button>} />
      <DataTable columns={columns} loading={drivers.isLoading} searchLabel="Search drivers"
        rows={drivers.data?.filter((d) => archived || !d.archived_at)} onRowClick={(d) => navigate(`/drivers/${d.id}`)}
        toolbar={<ShowArchived checked={archived} onChange={setArchived} />} />
      <FormSheet open={adding} onOpenChange={setAdding} title="Add driver" fields={fields} onSave={(v) => create.mutateAsync(v)} />
    </>
  )
}

export function DriverPage() {
  const { id } = useParams()
  const drivers = useDrivers()
  const driver = drivers.data?.find((d) => d.id === id)
  const fields = useDriverFields()
  const unit = useCompany()?.distance_unit ?? 'km'
  const loads = useLoads({ eq: { driver_id: id }, order: { column: 'scheduled_pickup', ascending: false } })
  const login = useList<Profile>('profiles', { eq: { id: driver?.profile_id } }, !!driver?.profile_id).data?.[0]
  const [editing, setEditing] = useState(false)
  const save = useAction((values: Row) => backend.update('drivers', id!, values), { success: 'Saved' })

  if (drivers.isLoading) return <Loading />
  if (!driver) return <EmptyState title="Driver not found" />
  return (
    <>
      <PageHeader title={driver.full_name} description={<Link className="text-link hover:underline" to="/drivers">Back to drivers</Link>}
        actions={<>
          <Button onClick={() => setEditing(true)}><Pencil /> Edit</Button>
          <ArchiveActions table="drivers" id={driver.id} name={driver.full_name} archived={!!driver.archived_at} listPath="/drivers" />
        </>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Personal">
          <Details items={[
            ['Date of birth', driver.date_of_birth && `${formatDate(driver.date_of_birth)} (age ${age(driver.date_of_birth)})`],
            ['Phone', driver.phone], ['Email', driver.email], ['Address', driver.address],
            ['Emergency contact', driver.emergency_name], ['Emergency phone', driver.emergency_phone],
          ]} />
        </Panel>
        <Panel title="Work">
          <Details items={[
            ['Licence class', driver.licence_class], ['Licence expiry', <ExpiryChip date={driver.licence_expiry} />],
            ['Pay', payLabel(driver, unit)], ['Status', titleCase(driver.status)],
            ['Skills', <span className="flex flex-wrap gap-1">{driver.skills.map((s) => <Chip key={s}>{s}</Chip>)}</span>],
            ['Login', driver.profile_id ? (login?.email ?? 'Linked') : 'No login'],
          ]} />
        </Panel>
      </div>
      <h2 className="mt-8 mb-3 font-semibold">Load history</h2>
      <LoadHistory loads={loads.data} loading={loads.isLoading} />
      <FormSheet open={editing} onOpenChange={setEditing} title={`Edit ${driver.full_name}`} record={driver} fields={fields} onSave={(v) => save.mutateAsync(v)} />
    </>
  )
}
