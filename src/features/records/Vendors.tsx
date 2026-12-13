import { Loader2, Pencil, Plus, Receipt, ScanText } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { DataTable, type Column } from '@/components/app/DataTable'
import { FormSheet, type FieldDef } from '@/components/app/FormSheet'
import { Details, EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { useTrailers, useTrucks } from '@/features/loads/data'
import { readText } from '@/features/ocr/engine'
import { parseInvoice } from '@/features/ocr/parseInvoice'
import { checkSlipFile } from '@/features/slips/files'
import { backend } from '@/lib/backend'
import type { Row } from '@/lib/backend/types'
import { DOCUMENT_TYPES, openFile, uploadFile } from '@/lib/files'
import { dateKey, formatDate, formatMoney, formatNumber } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { Purchase, Vendor } from '@/lib/types'
import { ArchiveActions, RowArchive, ShowArchived } from './shared'

const CATEGORIES = [
  { value: 'truck_repair', label: 'Truck repair' }, { value: 'trailer_repair', label: 'Trailer repair' },
  { value: 'oil_change', label: 'Oil change' }, { value: 'supplies', label: 'Supplies' }, { value: 'other', label: 'Other' },
]
const categoryLabel = (value: string) => CATEGORIES.find((c) => c.value === value)?.label ?? value
const vendorFields: FieldDef[] = [
  { name: 'name', label: 'Vendor name', required: true, wide: true },
  { name: 'category', label: 'Main category', type: 'select', required: true, options: CATEGORIES },
  { name: 'contact_name', label: 'Contact person' },
  { name: 'phone', label: 'Phone', type: 'tel' },
  { name: 'email', label: 'Email', type: 'email' },
]

const useVendors = () => useList<Vendor>('vendors', { order: { column: 'name' } })

export function VendorsPage() {
  const vendors = useVendors()
  const purchases = useList<Purchase>('v_purchases')
  const [adding, setAdding] = useState(false)
  const [archived, setArchived] = useState(false)
  const navigate = useNavigate()
  const create = useAction((values: Row) => backend.insert('vendors', values), { success: 'Vendor added' })
  const spend = (id: string) => purchases.data?.filter((p) => p.vendor_id === id && !p.archived_at).reduce((sum, p) => sum + Math.round(p.total * 100), 0) ?? 0
  const columns: Column<Vendor>[] = [
    { header: 'Vendor', value: (v) => v.name, cell: (v) => <span className="font-medium">{v.name}</span> },
    { header: 'Category', value: (v) => categoryLabel(v.category) },
    { header: 'Contact', value: (v) => v.contact_name },
    { header: 'Phone', value: (v) => v.phone },
    { header: 'Total spend', value: (v) => spend(v.id) / 100, cell: (v) => formatMoney(spend(v.id) / 100), align: 'right' },
  ]
  return (
    <>
      <PageHeader title="Vendors" description="Repairs, oil changes and supplies." actions={<Button onClick={() => setAdding(true)}><Plus /> Add vendor</Button>} />
      <DataTable columns={columns} loading={vendors.isLoading} searchLabel="Search vendors"
        rows={vendors.data?.filter((v) => archived || !v.archived_at)} onRowClick={(v) => navigate(`/vendors/${v.id}`)}
        toolbar={<ShowArchived checked={archived} onChange={setArchived} />} />
      <FormSheet open={adding} onOpenChange={setAdding} title="Add vendor" fields={vendorFields} onSave={(v) => create.mutateAsync(v)} />
    </>
  )
}

export function VendorPage() {
  const { id } = useParams()
  const vendors = useVendors()
  const vendor = vendors.data?.find((v) => v.id === id)
  const purchases = useList<Purchase>('v_purchases', { eq: { vendor_id: id }, order: { column: 'purchase_date', ascending: false } })
  const trucks = useTrucks()
  const trailers = useTrailers()
  const [editing, setEditing] = useState(false)
  const [purchase, setPurchase] = useState<Purchase | 'new' | null>(null)
  const [oldPurchases, setOldPurchases] = useState(false)
  const [scan, setScan] = useState<{ file: File; record: Row; read: string[]; notes: string[] } | null>(null)
  const [reading, setReading] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const save = useAction((values: Row) => backend.update('vendors', id!, values), { success: 'Saved' })
  const savePurchase = useAction(async ({ values, file }: { values: Row; file?: File }) => {
    const row = { ...values, ...(file ? { receipt_path: await uploadFile('receipts', file) } : {}) }
    return purchase && purchase !== 'new' ? backend.update('vendor_purchases', purchase.id, row) : backend.insert('vendor_purchases', { ...row, vendor_id: id })
  }, { success: 'Purchase saved' })

  const readInvoice = async (file: File) => {
    const problem = checkSlipFile(file)
    if (problem) return toast.error(problem)
    setReading(true)
    try {
      const lines = await readText(file)
      const found = parseInvoice(lines)
      const values = { item: found.item, purchase_date: found.purchase_date, quantity: found.quantity, unit_cost: found.unit_cost, category: found.category }
      const read = Object.entries(values).filter(([, value]) => value != null).map(([key]) => key)
      const notes = [...found.notes]
      const word = vendor?.name.toLowerCase().split(/\s+/)[0]
      if (word && !lines.some((l) => l.text.toLowerCase().includes(word))) notes.unshift(`The vendor name was not found on this invoice. Check it belongs to ${vendor!.name}.`)
      // What could not be read stays empty, including the date, so it is never silently today's
      setScan({ file, read, notes, record: { ...values, purchase_date: found.purchase_date ?? '', quantity: found.quantity ?? '1', category: found.category ?? vendor!.category } })
    } catch {
      toast.error('The invoice could not be read. Enter the purchase by hand and attach the file.')
      setScan({ file, read: [], notes: [], record: {} })
    } finally {
      setReading(false)
      setPurchase('new')
    }
  }

  if (vendors.isLoading) return <Loading />
  if (!vendor) return <EmptyState title="Vendor not found" />
  const columns: Column<Purchase>[] = [
    { header: 'Date', value: (p) => p.purchase_date, cell: (p) => formatDate(p.purchase_date) },
    { header: 'Item', value: (p) => p.item, cell: (p) => <span className="font-medium">{p.item}</span> },
    { header: 'Category', value: (p) => categoryLabel(p.category) },
    { header: 'Unit', value: (p) => p.truck_unit ?? p.trailer_unit },
    { header: 'Qty', value: (p) => p.quantity, cell: (p) => formatNumber(p.quantity, 2), align: 'right' },
    { header: 'Unit cost', value: (p) => p.unit_cost, cell: (p) => formatMoney(p.unit_cost), align: 'right' },
    { header: 'Total', value: (p) => p.total, cell: (p) => formatMoney(p.total), align: 'right' },
    { header: 'Receipt', value: (p) => (p.receipt_path ? 'yes' : ''), cell: (p) => p.receipt_path
      ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); void openFile('receipts', p.receipt_path!) }}><Receipt /> View</Button> : '—' },
    { header: '', value: () => '', cell: (p) => <RowArchive table="vendor_purchases" id={p.id} name={p.item} archived={!!p.archived_at} />, align: 'right' },
  ]
  return (
    <>
      <PageHeader title={vendor.name} description={<Link className="text-link hover:underline" to="/vendors">Back to vendors</Link>}
        actions={<>
          <Button onClick={() => { setScan(null); setPurchase('new') }}><Plus /> Add purchase</Button>
          <Button variant="outline" disabled={reading} onClick={() => picker.current?.click()}>
            {reading ? <Loader2 className="animate-spin" /> : <ScanText />}{reading ? 'Reading invoice…' : 'Read an invoice'}
          </Button>
          <input ref={picker} type="file" className="sr-only" tabIndex={-1} aria-label="Invoice file" accept={DOCUMENT_TYPES}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void readInvoice(file) }} />
          <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
          <ArchiveActions table="vendors" id={vendor.id} name={vendor.name} archived={!!vendor.archived_at} listPath="/vendors" />
        </>} />
      <Panel title="Details" className="mb-4">
        <Details items={[['Category', categoryLabel(vendor.category)], ['Contact', vendor.contact_name], ['Phone', vendor.phone], ['Email', vendor.email]]} />
      </Panel>
      <DataTable columns={columns} rows={purchases.data?.filter((p) => oldPurchases || !p.archived_at)} loading={purchases.isLoading} searchLabel="Search purchases" onRowClick={(p) => { setScan(null); setPurchase(p) }}
        toolbar={<ShowArchived checked={oldPurchases} onChange={setOldPurchases} />} />
      <FormSheet open={editing} onOpenChange={setEditing} title={`Edit ${vendor.name}`} record={vendor} fields={vendorFields} onSave={(v) => save.mutateAsync(v)} />
      <FormSheet open={!!purchase} onOpenChange={(open) => !open && setPurchase(null)} title={purchase === 'new' ? 'Add purchase' : 'Edit purchase'}
        description={scan ? ['Read on this device. Check every highlighted field before saving.', ...scan.notes].join(' ') : undefined}
        record={purchase === 'new' ? (scan?.record ?? null) : purchase}
        fields={([
          { name: 'item', label: 'Item', required: true, wide: true },
          { name: 'category', label: 'Category', type: 'select', required: true, default: vendor.category, options: CATEGORIES },
          { name: 'purchase_date', label: 'Date', type: 'date', required: true, default: dateKey() },
          { name: 'quantity', label: 'Quantity', type: 'number', required: true, default: '1', min: 0.01 },
          { name: 'unit_cost', label: 'Unit cost ($)', type: 'number', required: true },
          { name: 'truck_id', label: 'Related truck', type: 'select', options: trucks.data?.map((t) => ({ value: t.id, label: t.unit_no })) ?? [] },
          { name: 'trailer_id', label: 'Related trailer', type: 'select', options: trailers.data?.map((t) => ({ value: t.id, label: t.unit_no })) ?? [] },
          { name: 'file', label: 'Receipt (PDF or image)', type: 'file', accept: DOCUMENT_TYPES, wide: true, hint: scan ? `${scan.file.name} will be attached unless you choose another file.` : undefined },
        ] satisfies FieldDef[]).map((f) => (scan?.read.includes(f.name) ? { ...f, warn: true, hint: 'Check this: read from the invoice' } : f))}
        onSave={(values, files) => savePurchase.mutateAsync({ values, file: files.file ?? scan?.file })} />
    </>
  )
}
