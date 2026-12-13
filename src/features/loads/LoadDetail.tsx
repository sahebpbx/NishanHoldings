import { ArrowRight, Ban, Pencil, RotateCcw, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useConfirm } from '@/components/app/confirm'
import { Details, EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Chip, STATUS, StatusBadge } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { backend } from '@/lib/backend'
import { formatDateTime, formatMoney, formatNumber, formatPercent } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { LoadDocument, StatusEvent } from '@/lib/types'
import { BACK, BOARD, NEXT, useLoadWarnings, useMoveLoad } from './actions'
import { useCompany, useLoads } from './data'
import { formToRow, loadToForm } from './form'
import { LoadForm } from './LoadForm'
import { SlipViewer } from './SlipViewer'

export default function LoadDetail() {
  const { id } = useParams()
  const query = useLoads({ eq: { id } })
  const load = query.data?.find((l) => l.id === id)
  const history = useList<StatusEvent>('load_status_history', { eq: { load_id: id }, order: { column: 'id' } })
  const documents = useList<LoadDocument>('load_documents', { eq: { load_id: id }, order: { column: 'created_at' } })
  const unit = useCompany()?.distance_unit ?? 'km'
  const [editing, setEditing] = useState(false)
  const move = useMoveLoad()
  const warnings = useLoadWarnings()
  const confirm = useConfirm()
  const save = useAction((row: ReturnType<typeof formToRow>) => backend.update('loads', id!, row), { success: 'Load saved' })

  if (query.isLoading) return <Loading />
  if (!load) return <EmptyState title="Load not found" />
  const next = NEXT[load.status]
  const back = BACK[load.status]
  const locked = load.status === 'invoiced' || load.status === 'payment_received'
  const alerts = BOARD.slice(0, 3).includes(load.status) ? warnings(load) : []
  const slip = documents.data?.find((d) => d.kind === 'slip')
  const answer = (v: boolean | null) => (v == null ? null : v ? 'Yes' : 'No')

  return (
    <>
      <PageHeader
        title={`Load ${load.load_number}`}
        description={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={load.status} />
          <Link className="text-link hover:underline" to={`/clients/${load.client_id}`}>{load.client_name}</Link>
          {load.invoice_id && <Link className="text-link hover:underline" to={`/invoicing/${load.invoice_id}`}>Invoice {load.invoice_number}</Link>}</span>}
        actions={<>
          {next && <Button onClick={() => void move(load, { status: next.status })}>{next.label}<ArrowRight /></Button>}
          {back && <Button variant="outline" onClick={() => void move(load, { status: back })}><Undo2 /> Back to {STATUS[back].label}</Button>}
          <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
          {BOARD.slice(0, 3).includes(load.status) && (
            <Button variant="ghost" onClick={async () => {
              if (await confirm({ title: `Cancel load ${load.load_number}?`, description: 'The driver and equipment are released. You can restore it later.', action: 'Cancel load', destructive: true }))
                await move(load, { status: 'cancelled', driver_id: null, truck_id: null, trailer_id: null })
            }}><Ban /> Cancel load</Button>
          )}
          {load.status === 'cancelled' && <Button variant="outline" onClick={() => void move(load, { status: 'unassigned' })}><RotateCcw /> Restore</Button>}
        </>}
      />
      {alerts.length > 0 && <p role="status" className="bg-warning-bg text-warning mb-4 rounded-lg p-3 text-sm">{alerts.join('. ')}</p>}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Panel title="Trip">
            <Details items={[
              ['Pickup', `${load.pickup_address} (${load.pickup_province})`], ['Destination', `${load.dest_address} (${load.dest_province})`],
              ['Scheduled pickup', formatDateTime(load.scheduled_pickup)], ['Scheduled delivery', formatDateTime(load.scheduled_delivery)],
              ['Actual start', formatDateTime(load.actual_start)], ['Actual finish', formatDateTime(load.actual_finish)],
              ['Material', load.material], ['Weight or volume', load.weight != null && `${formatNumber(load.weight, 2)} ${load.weight_unit === 'm3' ? 'm³' : load.weight_unit}`],
              ['Number of loads', formatNumber(load.quantity, 2)], ['Distance', load.distance != null && `${formatNumber(load.distance)} ${unit}`],
              ['Client slip number', load.slip_number], ['Notes', load.notes],
            ]} />
          </Panel>
          <Panel title="Crew and equipment">
            <Details items={[
              ['Driver', load.driver_id && <Link className="text-link hover:underline" to={`/drivers/${load.driver_id}`}>{load.driver_name}</Link>],
              ['Truck', load.truck_id && <Link className="text-link hover:underline" to={`/fleet/trucks/${load.truck_id}`}>{load.truck_unit}</Link>],
              ['Trailer', load.trailer_id && <Link className="text-link hover:underline" to={`/fleet/trailers/${load.trailer_id}`}>{load.trailer_unit}</Link>],
            ]} />
          </Panel>
          <Panel title="Charges">
            <Details items={[
              ['Price per load', formatMoney(load.price)], ['Subtotal', formatMoney(load.subtotal)],
              [load.tax_type === 'zero_rated' ? 'Tax (zero-rated)' : `${load.tax_type} ${formatPercent(load.tax_rate)}`, formatMoney(load.tax_amount)],
              ['Total', <strong>{formatMoney(load.total)}</strong>],
            ]} />
          </Panel>
          {(load.salt_impacted != null || load.asphalt_impacted != null || load.deposited_at) && (
            <Panel title="Excess soil hauling record">
              <Details items={[['Salt-impacted', answer(load.salt_impacted)], ['Asphalt-impacted', answer(load.asphalt_impacted)], ['Deposited at', formatDateTime(load.deposited_at)], ['Received by', load.receiver_name], ['Receiver phone', load.receiver_phone]]} />
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          <Panel title="Original slip" actions={slip?.reading_source === 'sample' ? <Chip tone="warn">Sample reading</Chip> : slip?.reading_source === 'ocr' ? <Chip tone="info">Read by OCR, then confirmed</Chip> : undefined}>
            {slip ? <SlipViewer path={slip.file_path} mimeType={slip.mime_type} name={slip.file_name} />
              : <EmptyState title="No slip attached" hint="This load was entered by hand." />}
          </Panel>
          <Panel title="Status history">
            <ol className="relative space-y-4 border-l pl-4">
              {history.data?.map((event) => (
                <li key={event.id} className="relative text-sm">
                  <span aria-hidden className={`absolute top-1.5 -left-[21px] size-2.5 rounded-full ${STATUS[event.to_status].dot}`} />
                  <p className="font-medium">{STATUS[event.to_status].label}</p>
                  <p className="text-muted-foreground text-xs">{event.changed_by_name} · {formatDateTime(event.changed_at)}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>Edit load {load.load_number}</SheetTitle>
            <SheetDescription>{locked ? 'This load is invoiced, so pricing and driver are locked. Void the invoice to change them.' : 'Fields marked * are required.'}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            {editing && <LoadForm editing locked={locked} defaults={loadToForm(load)} submitLabel="Save changes" onCancel={() => setEditing(false)}
              onSubmit={async (values) => {
                await save.mutateAsync(formToRow(values, { actuals: true }))
                setEditing(false)
              }} />}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
