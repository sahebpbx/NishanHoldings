import { FileText, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { DataTable, type Column } from '@/components/app/DataTable'
import { FormSheet } from '@/components/app/FormSheet'
import { Details, EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { useClients, useLoads } from '@/features/loads/data'
import { backend } from '@/lib/backend'
import type { Row } from '@/lib/backend/types'
import { DOCUMENT_TYPES, openFile, uploadFile } from '@/lib/files'
import { formatDate, formatMoney } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { Client, Contract } from '@/lib/types'
import { useClientFields } from './clientFields'
import { ArchiveActions, LoadHistory, RowArchive, ShowArchived } from './shared'

export function ClientsPage() {
  const clients = useClients()
  const fields = useClientFields()
  const [adding, setAdding] = useState(false)
  const [archived, setArchived] = useState(false)
  const navigate = useNavigate()
  const create = useAction((values: Row) => backend.insert('clients', values), { success: 'Client added' })
  const columns: Column<Client>[] = [
    { header: 'Business', value: (c) => c.business_name, cell: (c) => <span className="font-medium">{c.business_name}</span> },
    { header: 'Contact', value: (c) => c.contact_name },
    { header: 'Email', value: (c) => c.email },
    { header: 'Phone', value: (c) => c.phone },
    { header: 'Province', value: (c) => c.province },
    { header: 'Price / load', value: (c) => c.default_price, cell: (c) => formatMoney(c.default_price), align: 'right' },
  ]
  return (
    <>
      <PageHeader title="Clients" description="Who you haul for, their pricing and contracts." actions={<Button onClick={() => setAdding(true)}><Plus /> Add client</Button>} />
      <DataTable columns={columns} loading={clients.isLoading} searchLabel="Search clients"
        rows={clients.data?.filter((c) => archived || !c.archived_at)} onRowClick={(c) => navigate(`/clients/${c.id}`)}
        toolbar={<ShowArchived checked={archived} onChange={setArchived} />} />
      <FormSheet open={adding} onOpenChange={setAdding} title="Add client" fields={fields} onSave={(v) => create.mutateAsync(v)} />
    </>
  )
}

export function ClientPage() {
  const { id } = useParams()
  const clients = useClients()
  const client = clients.data?.find((c) => c.id === id)
  const fields = useClientFields()
  const loads = useLoads({ eq: { client_id: id }, order: { column: 'scheduled_pickup', ascending: false } })
  const contracts = useList<Contract>('client_contracts', { eq: { client_id: id }, order: { column: 'start_date', ascending: false } })
  const [editing, setEditing] = useState(false)
  const [oldContracts, setOldContracts] = useState(false)
  const [contract, setContract] = useState<Contract | 'new' | null>(null)
  const save = useAction((values: Row) => backend.update('clients', id!, values), { success: 'Saved' })
  const saveContract = useAction(async ({ values, file }: { values: Row; file?: File }) => {
    const row = { ...values, ...(file ? { file_path: await uploadFile('contracts', file) } : {}) }
    return contract && contract !== 'new' ? backend.update('client_contracts', contract.id, row) : backend.insert('client_contracts', { ...row, client_id: id })
  }, { success: 'Contract saved' })

  if (clients.isLoading) return <Loading />
  if (!client) return <EmptyState title="Client not found" />
  const shownContracts = contracts.data?.filter((c) => oldContracts || !c.archived_at) ?? []
  return (
    <>
      <PageHeader title={client.business_name} description={<Link className="text-link hover:underline" to="/clients">Back to clients</Link>}
        actions={<>
          <Button onClick={() => setEditing(true)}><Pencil /> Edit</Button>
          <ArchiveActions table="clients" id={client.id} name={client.business_name} archived={!!client.archived_at} listPath="/clients" />
        </>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Details">
          <Details items={[
            ['Corporation ID', client.corporation_id], ['Contact', client.contact_name], ['Email', client.email], ['Phone', client.phone],
            ['Address', [client.address, client.city, client.province].filter(Boolean).join(', ')],
            ['Default price per load', formatMoney(client.default_price)],
            ['Tax', client.tax_setting === 'zero_rated' ? 'Zero-rated' : 'GST/HST by destination'],
          ]} />
        </Panel>
        <Panel title="Contracts" actions={<Button size="sm" variant="outline" onClick={() => setContract('new')}><Plus /> Add contract</Button>}>
          {contracts.data?.some((c) => c.archived_at) && <ShowArchived checked={oldContracts} onChange={setOldContracts} />}
          {shownContracts.length ? (
            <ul className="divide-y text-sm">
              {shownContracts.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                  <span><span className="font-medium">{c.contract_number}</span>
                    <span className="text-muted-foreground block text-xs">Signed {formatDate(c.signed_date)} · {formatDate(c.start_date)} to {formatDate(c.end_date)}</span></span>
                  <span className="flex gap-1">
                    {c.file_path && <Button size="sm" variant="ghost" onClick={() => void openFile('contracts', c.file_path!)}><FileText /> File</Button>}
                    <Button size="sm" variant="ghost" onClick={() => setContract(c)} aria-label={`Edit contract ${c.contract_number}`}><Pencil /></Button>
                    <RowArchive table="client_contracts" id={c.id} name={`contract ${c.contract_number}`} archived={!!c.archived_at} />
                  </span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No contracts yet" hint="Upload the signed copy so it is one click away." />}
        </Panel>
      </div>
      <h2 className="mt-8 mb-3 font-semibold">Load history</h2>
      <LoadHistory loads={loads.data} loading={loads.isLoading} />
      <FormSheet open={editing} onOpenChange={setEditing} title={`Edit ${client.business_name}`} record={client} fields={fields} onSave={(v) => save.mutateAsync(v)} />
      <FormSheet open={!!contract} onOpenChange={(open) => !open && setContract(null)} title={contract === 'new' ? 'Add contract' : 'Edit contract'}
        record={contract === 'new' ? null : contract}
        fields={[
          { name: 'contract_number', label: 'Contract number', required: true },
          { name: 'signed_date', label: 'Signed date', type: 'date' },
          { name: 'start_date', label: 'Start', type: 'date' },
          { name: 'end_date', label: 'End', type: 'date' },
          { name: 'file', label: 'Signed copy (PDF or image)', type: 'file', accept: DOCUMENT_TYPES, wide: true },
        ]}
        onSave={(values, files) => saveContract.mutateAsync({ values, file: files.file })} />
    </>
  )
}
