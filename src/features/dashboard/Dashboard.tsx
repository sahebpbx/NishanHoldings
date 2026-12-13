import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { DataTable, type Column } from '@/components/app/DataTable'
import { EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Chip, STATUS, StatusBadge } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useClients, useDrivers, useLoads, useTrailers, useTrucks } from '@/features/loads/data'
import { EARNED, revenueOf } from '@/features/reports/aggregate'
import { dateKey, daysUntil, formatDate, formatDateTime, formatMoney, fromInputDateTime } from '@/lib/format'
import { useList } from '@/lib/queries'
import type { Contract, Invoice, Load, LoadStatus } from '@/lib/types'
import { cn } from '@/lib/utils'
import { RangePicker, useRange } from './range'
import { RevenueChart } from './RevenueChart'

const columns: Column<Load>[] = [
  { header: 'Load', value: (l) => l.load_number, cell: (l) => <span className="font-medium">{l.load_number}</span> },
  { header: 'Pickup', value: (l) => l.scheduled_pickup, cell: (l) => formatDateTime(l.scheduled_pickup) },
  { header: 'Client', value: (l) => l.client_name },
  { header: 'Status', value: (l) => STATUS[l.status].label, cell: (l) => <StatusBadge status={l.status} /> },
  { header: 'Driver', value: (l) => l.driver_name },
  { header: 'Truck', value: (l) => l.truck_unit },
  { header: 'Trailer', value: (l) => l.trailer_unit },
  { header: 'Before tax', value: (l) => l.subtotal, cell: (l) => formatMoney(l.subtotal), align: 'right' },
]

function Tile({ label, value, note, to }: { label: string; value: ReactNode; note: ReactNode; to: string }) {
  return (
    <Link to={to} className="focus-visible:ring-ring rounded-xl">
      <Card className="hover:border-primary h-full gap-1 p-4 transition-colors">
        <p className="text-muted-foreground text-sm">{label}</p>
        <p className="text-3xl font-semibold tracking-tight">{value}</p>
        <p className="text-muted-foreground text-xs">{note}</p>
      </Card>
    </Link>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const range = useRange()
  const today = dateKey()
  const todays = useLoads({ gte: { scheduled_pickup: fromInputDateTime(`${today}T00:00`) }, lte: { scheduled_pickup: fromInputDateTime(`${today}T23:59`) } })
  const ranged = useLoads(range.query)
  const invoices = useList<Invoice>('v_invoices', { eq: { status: 'issued' } })
  const drivers = useDrivers()
  const trucks = useTrucks()
  const trailers = useTrailers()
  const clients = useClients()
  const contracts = useList<Contract>('client_contracts')

  const todayLoads = todays.data ?? []
  const busy = new Set(todayLoads.filter((l) => l.status === 'assigned' || l.status === 'wip').flatMap((l) => [l.driver_id, l.truck_id, l.trailer_id]))
  const availability = (list: { id: string; status: string; archived_at: string | null }[] | undefined) => {
    const usable = (list ?? []).filter((r) => !r.archived_at && r.status === 'active')
    return { free: usable.filter((r) => !busy.has(r.id)).length, busy: usable.filter((r) => busy.has(r.id)).length }
  }
  const unpaid = (invoices.data ?? []).reduce((sum, i) => sum + Math.round((i.total - i.amount_paid) * 100), 0) / 100
  const overdue = (invoices.data ?? []).filter((i) => i.due_date < today).length

  const expiring = [
    ...(drivers.data ?? []).filter((d) => !d.archived_at).map((d) => ({ what: `${d.full_name}: licence`, date: d.licence_expiry, to: `/drivers/${d.id}` })),
    ...[...(trucks.data ?? []).map((t) => ({ ...t, kind: 'trucks' })), ...(trailers.data ?? []).map((t) => ({ ...t, kind: 'trailers' }))]
      .filter((t) => !t.archived_at)
      .flatMap((t) => [
        { what: `${t.unit_no}: insurance`, date: t.insurance_expiry, to: `/fleet/${t.kind}/${t.id}` },
        { what: `${t.unit_no}: inspection`, date: t.inspection_expiry, to: `/fleet/${t.kind}/${t.id}` },
      ]),
    ...(contracts.data ?? []).filter((c) => !c.archived_at).map((c) => ({ what: `${clients.data?.find((x) => x.id === c.client_id)?.business_name ?? 'Client'}: contract ${c.contract_number}`, date: c.end_date, to: `/clients/${c.client_id}` })),
  ].filter((e): e is { what: string; date: string; to: string } => !!e.date && daysUntil(e.date) <= 30)
    .sort((a, b) => a.date.localeCompare(b.date))

  const rangedLoads = ranged.data ?? []
  const statuses: LoadStatus[] = ['unassigned', 'assigned', 'wip', 'completed', 'invoiced', 'payment_received']

  return (
    <>
      <PageHeader title="Dashboard" description="Today's operation at a glance." actions={<Button asChild><Link to="/loads/new"><Plus /> New load</Link></Button>} />

      <section aria-label="Today's loads by status" className="mb-4">
        <h2 className="mb-2 text-sm font-semibold">Today's loads</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {statuses.map((s) => (
            <Link key={s} to={`/dispatch?view=list&status=${s}`} className="bg-card hover:border-primary rounded-xl border p-3 transition-colors">
              <p className="flex items-center gap-1.5 text-xs font-medium"><span aria-hidden className={cn('size-2 rounded-full', STATUS[s].dot)} />{STATUS[s].label}</p>
              <p className="mt-1 text-2xl font-semibold" data-testid={`today-${s}`}>{todays.isLoading ? '–' : todayLoads.filter((l) => l.status === s).length}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Unpaid invoices" value={formatMoney(unpaid)} note={`${invoices.data?.length ?? 0} outstanding, ${overdue} overdue`} to="/invoicing?tab=invoices" />
        <Tile label="Trucks free today" value={availability(trucks.data).free} note={`${availability(trucks.data).busy} busy`} to="/fleet" />
        <Tile label="Trailers free today" value={availability(trailers.data).free} note={`${availability(trailers.data).busy} busy`} to="/fleet?tab=trailers" />
        <Tile label="Drivers free today" value={availability(drivers.data).free} note={`${availability(drivers.data).busy} busy`} to="/drivers" />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{range.label}</h2>
        <RangePicker range={range} />
      </div>
      <div className="mb-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel title="Revenue before tax" actions={<span className="text-xl font-semibold">{formatMoney(revenueOf(rangedLoads))}</span>}>
          {ranged.isLoading ? <Loading rows={4} /> : rangedLoads.some((l) => EARNED.includes(l.status))
            ? <RevenueChart from={range.from} to={range.to} points={rangedLoads.filter((l) => EARNED.includes(l.status)).map((l) => ({ date: dateKey(l.scheduled_pickup), revenue: l.subtotal }))} />
            : <EmptyState title="No completed loads in this range" />}
          <p className="text-muted-foreground mt-2 text-xs">Completed, invoiced and paid loads, by scheduled pickup date.</p>
        </Panel>
        <Panel title="Expiring within 30 days">
          {expiring.length ? (
            <ul className="max-h-64 divide-y overflow-y-auto text-sm">
              {expiring.map((e) => (
                <li key={e.what}>
                  <Link to={e.to} className="hover:bg-muted flex items-center justify-between gap-3 rounded px-1 py-2">
                    <span className="min-w-0 truncate">{e.what}</span>
                    <Chip tone={daysUntil(e.date) < 0 ? 'bad' : 'warn'}>{daysUntil(e.date) < 0 ? `Expired ${formatDate(e.date)}` : `${daysUntil(e.date)} days`}</Chip>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="Nothing expiring" />}
        </Panel>
      </div>
      <DataTable columns={columns} rows={rangedLoads} loading={ranged.isLoading} searchLabel="Search loads, drivers, trucks" onRowClick={(l) => navigate(`/loads/${l.id}`)} />
    </>
  )
}
