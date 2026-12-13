import { FileText, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useConfirm } from '@/components/app/confirm'
import { DataTable, type Column } from '@/components/app/DataTable'
import { Field } from '@/components/app/Field'
import { NativeSelect } from '@/components/app/NativeSelect'
import { EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useClients, useLoads } from '@/features/loads/data'
import { cents } from '@/features/reports/aggregate'
import { backend } from '@/lib/backend'
import { addDays, dateKey, formatDate, formatMoney } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { Invoice } from '@/lib/types'
import { InvoiceStatus } from './InvoiceStatus'

const columns: Column<Invoice>[] = [
  { header: 'Invoice', value: (i) => i.invoice_number, cell: (i) => <span className="font-medium">{i.invoice_number}</span> },
  { header: 'Client', value: (i) => i.client_name },
  { header: 'Issued', value: (i) => i.issue_date, cell: (i) => formatDate(i.issue_date) },
  { header: 'Due', value: (i) => i.due_date, cell: (i) => formatDate(i.due_date) },
  { header: 'Status', value: (i) => i.status, cell: (i) => <InvoiceStatus invoice={i} /> },
  { header: 'Total', value: (i) => i.total, cell: (i) => formatMoney(i.total), align: 'right' },
  { header: 'Balance', value: (i) => (i.status === 'issued' ? i.total - i.amount_paid : 0), cell: (i) => formatMoney(i.status === 'issued' ? (cents(i.total) - cents(i.amount_paid)) / 100 : 0), align: 'right' },
]

function CreateInvoice() {
  const navigate = useNavigate()
  const confirm = useConfirm()
  const clients = useClients()
  const ready = useLoads({ eq: { status: 'completed' } })
  const [clientId, setClientId] = useState('')
  const [from, setFrom] = useState(addDays(dateKey(), -90))
  const [to, setTo] = useState(dateKey())
  const [excluded, setExcluded] = useState<Set<string>>(new Set())

  const inRange = (ready.data ?? []).filter((l) => dateKey(l.scheduled_pickup) >= from && dateKey(l.scheduled_pickup) <= to)
  const loads = inRange.filter((l) => l.client_id === clientId)
  const selected = loads.filter((l) => !excluded.has(l.id))
  const sum = (key: 'subtotal' | 'tax_amount' | 'total') => selected.reduce((s, l) => s + cents(l[key]), 0) / 100
  const counts = new Map<string, number>()
  for (const l of inRange) counts.set(l.client_id, (counts.get(l.client_id) ?? 0) + 1)

  const generate = useAction(async () => {
    const invoice = await backend.rpc<Invoice>('create_invoice', { p_client_id: clientId, p_period_start: from, p_period_end: to, p_load_ids: selected.map((l) => l.id), p_issue_date: dateKey() })
    navigate(`/invoicing/${invoice.id}`)
    return invoice
  }, { success: 'Invoice generated' })

  return (
    <div className="space-y-4">
      <Panel>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Client">{(id) => (
            <NativeSelect id={id} value={clientId} onChange={(e) => { setClientId(e.target.value); setExcluded(new Set()) }}>
              <option value="">Choose a client</option>
              {clients.data?.filter((c) => !c.archived_at || counts.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.business_name} ({counts.get(c.id) ?? 0} ready)</option>)}
            </NativeSelect>
          )}</Field>
          <Field label="From">{(id) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="To">{(id) => <Input id={id} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
        </div>
      </Panel>
      {ready.isLoading ? <Loading /> : !clientId ? (
        <Panel><EmptyState title="Choose a client to see loads ready to invoice" hint={`${inRange.length} completed loads are waiting across ${counts.size} clients.`}
          action={<div className="mt-2 flex max-w-2xl flex-wrap justify-center gap-2">
            {clients.data?.filter((c) => counts.has(c.id)).map((c) => <Button key={c.id} variant="outline" size="sm" onClick={() => { setClientId(c.id); setExcluded(new Set()) }}>{c.business_name} · {counts.get(c.id)}</Button>)}
          </div>} /></Panel>
      ) : !loads.length ? (
        <Panel><EmptyState title="No completed loads to invoice" hint="Only completed loads that are not already on an invoice appear here." /></Panel>
      ) : (
        <Panel title="Preview">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input type="checkbox" aria-label="Select all loads" className="size-4 accent-[#d98a0b]" checked={selected.length === loads.length}
                    onChange={(e) => setExcluded(e.target.checked ? new Set() : new Set(loads.map((l) => l.id)))} />
                </TableHead>
                <TableHead>Load</TableHead><TableHead>Date</TableHead><TableHead>Route</TableHead>
                <TableHead className="text-right">Subtotal</TableHead><TableHead className="text-right">Tax</TableHead><TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loads.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <input type="checkbox" aria-label={`Include ${l.load_number}`} className="size-4 accent-[#d98a0b]" checked={!excluded.has(l.id)}
                      onChange={(e) => { const next = new Set(excluded); if (e.target.checked) next.delete(l.id); else next.add(l.id); setExcluded(next) }} />
                  </TableCell>
                  <TableCell className="font-medium">{l.load_number}</TableCell>
                  <TableCell>{formatDate(dateKey(l.scheduled_pickup))}</TableCell>
                  <TableCell className="max-w-72 truncate">{l.pickup_address} → {l.dest_address}</TableCell>
                  <TableCell className="text-right">{formatMoney(l.subtotal)}</TableCell>
                  <TableCell className="text-right">{formatMoney(l.tax_amount)}</TableCell>
                  <TableCell className="text-right">{formatMoney(l.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t pt-4">
            <dl className="grid grid-cols-[auto_auto] gap-x-8 gap-y-1 text-sm tabular-nums">
              <dt className="text-muted-foreground">{selected.length} loads, subtotal</dt><dd className="text-right">{formatMoney(sum('subtotal'))}</dd>
              <dt className="text-muted-foreground">GST/HST</dt><dd className="text-right">{formatMoney(sum('tax_amount'))}</dd>
              <dt className="font-semibold">Total</dt><dd className="text-right text-lg font-semibold" data-testid="invoice-total">{formatMoney(sum('total'))}</dd>
            </dl>
            <Button size="lg" disabled={!selected.length || generate.isPending} onClick={async () => {
              if (await confirm({ title: 'Generate this invoice?', description: `${selected.length} loads totalling ${formatMoney(sum('total'))} are marked invoiced.`, action: 'Generate invoice' }))
                generate.mutate(undefined)
            }}>
              {generate.isPending ? <Loader2 className="animate-spin" /> : <FileText />} Generate invoice
            </Button>
          </div>
        </Panel>
      )}
    </div>
  )
}

export default function Invoicing() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'invoices' ? 'invoices' : 'create'
  const invoices = useList<Invoice>('v_invoices', { order: { column: 'invoice_number', ascending: false } })
  const navigate = useNavigate()
  return (
    <>
      <PageHeader title="Invoicing" description="Bill completed loads and record the cheques that pay them." />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })} className="gap-4">
        <TabsList><TabsTrigger value="create">Create invoice</TabsTrigger><TabsTrigger value="invoices">Invoices</TabsTrigger></TabsList>
        <TabsContent value={tab}>
      {tab === 'create' ? <CreateInvoice /> : (
        <DataTable columns={columns} rows={invoices.data} loading={invoices.isLoading} searchLabel="Search invoices" onRowClick={(i) => navigate(`/invoicing/${i.id}`)} />
      )}
        </TabsContent>
      </Tabs>
    </>
  )
}
