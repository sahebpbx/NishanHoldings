import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { FormSheet } from '@/components/app/FormSheet'
import { Details, EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { useLoads, useTrailers, useTrucks } from '@/features/loads/data'
import { backend } from '@/lib/backend'
import type { Row } from '@/lib/backend/types'
import { formatDate, formatMoney, formatNumber } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { Purchase, Truck } from '@/lib/types'
import { trailerFields, truckFields } from './equipment'
import { ArchiveActions, ExpiryChip, LoadHistory, titleCase } from './shared'

export default function EquipmentDetail() {
  const { kind, id } = useParams()
  const isTruck = kind === 'trucks'
  const trucks = useTrucks()
  const trailers = useTrailers()
  const query = isTruck ? trucks : trailers
  const unit = query.data?.find((r) => r.id === id) as Truck | undefined
  const column = isTruck ? 'truck_id' : 'trailer_id'
  const loads = useLoads({ eq: { [column]: id }, order: { column: 'scheduled_pickup', ascending: false } })
  const purchases = useList<Purchase>('v_purchases', { eq: { [column]: id, archived_at: null }, order: { column: 'purchase_date', ascending: false } })
  const [editing, setEditing] = useState(false)
  const save = useAction((values: Row) => backend.update(isTruck ? 'trucks' : 'trailers', id!, values), { success: 'Saved' })

  if (query.isLoading) return <Loading />
  if (!unit) return <EmptyState title="Not found" />
  return (
    <>
      <PageHeader title={`${isTruck ? 'Truck' : 'Trailer'} ${unit.unit_no}`}
        description={<Link className="text-link hover:underline" to={`/fleet?tab=${kind}`}>Back to fleet</Link>}
        actions={<>
          <Button onClick={() => setEditing(true)}><Pencil /> Edit</Button>
          <ArchiveActions table={kind!} id={unit.id} name={unit.unit_no} archived={!!unit.archived_at} listPath={`/fleet?tab=${kind}`} />
        </>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Details">
          <Details items={[
            ['Plate', unit.plate], ['Type', unit.type],
            ...(isTruck ? [['Make and model', [unit.make, unit.model].filter(Boolean).join(' ')], ['Year', unit.year]] as [string, React.ReactNode][] : []),
            ['Max load', unit.max_load_t ? `${formatNumber(unit.max_load_t)} t` : null],
            ['Capacity', unit.capacity_m3 ? `${formatNumber(unit.capacity_m3)} m³` : null],
            ['Status', titleCase(unit.status)],
            ['Insurance expiry', <ExpiryChip date={unit.insurance_expiry} />],
            ['Inspection expiry', <ExpiryChip date={unit.inspection_expiry} />],
          ]} />
        </Panel>
        <Panel title="Repairs and purchases">
          {purchases.data?.length ? (
            <ul className="divide-y text-sm">
              {purchases.data.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2">
                  <span><span className="font-medium">{p.item}</span><span className="text-muted-foreground block text-xs">{p.vendor_name} · {formatDate(p.purchase_date)}</span></span>
                  <span className="tabular-nums">{formatMoney(p.total)}</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No purchases recorded" />}
        </Panel>
      </div>
      <h2 className="mt-8 mb-3 font-semibold">Load history</h2>
      <LoadHistory loads={loads.data} loading={loads.isLoading} />
      <FormSheet open={editing} onOpenChange={setEditing} title={`Edit ${unit.unit_no}`} record={unit}
        fields={isTruck ? truckFields : trailerFields} onSave={(values) => save.mutateAsync(values)} />
    </>
  )
}
