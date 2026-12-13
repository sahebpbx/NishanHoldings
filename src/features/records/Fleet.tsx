import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { DataTable, type Column } from '@/components/app/DataTable'
import { FormSheet } from '@/components/app/FormSheet'
import { PageHeader } from '@/components/app/page'
import { Chip } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTrailers, useTrucks } from '@/features/loads/data'
import { backend } from '@/lib/backend'
import type { Row } from '@/lib/backend/types'
import { formatNumber } from '@/lib/format'
import { useAction } from '@/lib/queries'
import type { Trailer, Truck } from '@/lib/types'
import { trailerFields, truckFields } from './equipment'
import { ExpiryChip, ShowArchived, titleCase } from './shared'

const columns: Column<Truck | Trailer>[] = [
  { header: 'Unit', value: (r) => r.unit_no, cell: (r) => <span className="font-medium">{r.unit_no}</span> },
  { header: 'Plate', value: (r) => r.plate },
  { header: 'Type', value: (r) => r.type },
  { header: 'Max load (t)', value: (r) => r.max_load_t, cell: (r) => formatNumber(r.max_load_t), align: 'right' },
  { header: 'Status', value: (r) => r.status, cell: (r) => <Chip tone={r.status === 'active' ? 'good' : r.status === 'maintenance' ? 'warn' : 'bad'}>{titleCase(r.status)}</Chip> },
  { header: 'Insurance', value: (r) => r.insurance_expiry, cell: (r) => <ExpiryChip date={r.insurance_expiry} /> },
  { header: 'Inspection', value: (r) => r.inspection_expiry, cell: (r) => <ExpiryChip date={r.inspection_expiry} /> },
]

export default function Fleet() {
  const [params, setParams] = useSearchParams()
  const kind = params.get('tab') === 'trailers' ? 'trailers' : 'trucks'
  const trucks = useTrucks()
  const trailers = useTrailers()
  const query = kind === 'trucks' ? trucks : trailers
  const [adding, setAdding] = useState(false)
  const [archived, setArchived] = useState(false)
  const navigate = useNavigate()
  const create = useAction((values: Row) => backend.insert(kind, values), { success: 'Added' })
  const noun = kind === 'trucks' ? 'truck' : 'trailer'

  return (
    <>
      <PageHeader title="Fleet" description="Trucks and trailers, with insurance and inspection dates."
        actions={<Button onClick={() => setAdding(true)}><Plus /> Add {noun}</Button>} />
      <Tabs value={kind} onValueChange={(v) => setParams({ tab: v }, { replace: true })} className="gap-4">
        <TabsList><TabsTrigger value="trucks">Trucks</TabsTrigger><TabsTrigger value="trailers">Trailers</TabsTrigger></TabsList>
        <TabsContent value={kind}>
      <DataTable key={kind} columns={columns} loading={query.isLoading} searchLabel={`Search ${kind}`}
        rows={query.data?.filter((r) => archived || !r.archived_at)}
        onRowClick={(r) => navigate(`/fleet/${kind}/${r.id}`)}
        toolbar={<ShowArchived checked={archived} onChange={setArchived} />} />
        </TabsContent>
      </Tabs>
      <FormSheet open={adding} onOpenChange={setAdding} title={`Add ${noun}`} fields={kind === 'trucks' ? truckFields : trailerFields}
        onSave={(values) => create.mutateAsync(values)} />
    </>
  )
}
