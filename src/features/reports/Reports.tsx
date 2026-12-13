import { Download } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { DataTable, type Column } from '@/components/app/DataTable'
import { PageHeader, Panel } from '@/components/app/page'
import { STATUS, StatusBadge } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RangePicker, useRange } from '@/features/dashboard/range'
import { RevenueChart } from '@/features/dashboard/RevenueChart'
import { useCompany, useLoads } from '@/features/loads/data'
import { dateKey, downloadCsv, formatDate, formatMoney, formatNumber } from '@/lib/format'
import type { Load } from '@/lib/types'
import { EARNED, groupLoads, hoursOf, revenueOf, type Group } from './aggregate'

const REPORTS = [
  { id: 'loads', label: 'Loads' }, { id: 'revenue', label: 'Revenue' }, { id: 'client', label: 'By client' },
  { id: 'driver', label: 'By driver' }, { id: 'truck', label: 'By truck' },
]

export default function Reports() {
  const range = useRange()
  const [params] = useSearchParams()
  const report = REPORTS.find((r) => r.id === params.get('report'))?.id ?? 'loads'
  const query = useLoads(range.query)
  const unit = useCompany()?.distance_unit ?? 'km'
  const navigate = useNavigate()
  const loads = query.data ?? []
  const earned = loads.filter((l) => EARNED.includes(l.status))

  const loadColumns: Column<Load>[] = [
    { header: 'Load', value: (l) => l.load_number },
    { header: 'Date', value: (l) => dateKey(l.scheduled_pickup), cell: (l) => formatDate(dateKey(l.scheduled_pickup)) },
    { header: 'Client', value: (l) => l.client_name },
    { header: 'Status', value: (l) => STATUS[l.status].label, cell: (l) => <StatusBadge status={l.status} /> },
    { header: 'Driver', value: (l) => l.driver_name },
    { header: 'Truck', value: (l) => l.truck_unit },
    { header: 'Material', value: (l) => l.material },
    { header: 'Subtotal', value: (l) => l.subtotal, cell: (l) => formatMoney(l.subtotal), align: 'right' },
    { header: 'Tax', value: (l) => l.tax_amount, cell: (l) => formatMoney(l.tax_amount), align: 'right' },
    { header: 'Total', value: (l) => l.total, cell: (l) => formatMoney(l.total), align: 'right' },
  ]

  const byDay = [...new Set(earned.map((l) => dateKey(l.scheduled_pickup)))].sort().map((day) => {
    const rows = earned.filter((l) => dateKey(l.scheduled_pickup) === day)
    return { id: day, name: day, loads: rows.length, revenue: revenueOf(rows), tax: rows.reduce((s, l) => s + Math.round(l.tax_amount * 100), 0) / 100, distance: 0, hours: rows.reduce((s, l) => s + hoursOf(l), 0) }
  })
  const groups: Group[] = report === 'revenue' ? byDay
    : report === 'client' ? groupLoads(loads, (l) => [l.client_id, l.client_name])
    : report === 'driver' ? groupLoads(loads, (l) => [l.driver_id, l.driver_name])
    : groupLoads(loads, (l) => [l.truck_id, l.truck_unit])

  const nameHeader = { revenue: 'Date', client: 'Client', driver: 'Driver', truck: 'Truck', loads: '' }[report]!
  const groupColumns: Column<Group>[] = [
    { header: nameHeader, value: (g) => g.name, cell: (g) => <span className="font-medium">{report === 'revenue' ? formatDate(g.name) : g.name}</span> },
    { header: 'Loads', value: (g) => g.loads, align: 'right' },
    { header: 'Revenue', value: (g) => g.revenue, cell: (g) => formatMoney(g.revenue), align: 'right' },
    { header: 'GST/HST', value: (g) => g.tax, cell: (g) => formatMoney(g.tax), align: 'right' },
    ...(report === 'driver' || report === 'truck' ? [
      { header: 'Hours', value: (g: Group) => g.hours, cell: (g: Group) => formatNumber(g.hours), align: 'right' as const },
      { header: `Distance (${unit})`, value: (g: Group) => g.distance, cell: (g: Group) => formatNumber(g.distance, 0), align: 'right' as const },
    ] : []),
  ]

  const exportCsv = () => {
    const name = `${report}-${range.from}-to-${range.to}.csv`
    if (report === 'loads')
      downloadCsv(name, [
        ['Load', 'Date', 'Client', 'Status', 'Pickup', 'Destination', 'Driver', 'Truck', 'Trailer', 'Material', 'Weight', 'Unit', 'Quantity', 'Slip', 'Subtotal', 'Tax type', 'Tax', 'Total'],
        ...loads.map((l) => [l.load_number, dateKey(l.scheduled_pickup), l.client_name, STATUS[l.status].label, l.pickup_address, l.dest_address, l.driver_name, l.truck_unit, l.trailer_unit, l.material, l.weight, l.weight_unit, l.quantity, l.slip_number, l.subtotal, l.tax_type, l.tax_amount, l.total]),
      ])
    else
      downloadCsv(name, [groupColumns.map((c) => c.header), ...groups.map((g) => groupColumns.map((c) => {
        const value = c.value(g)
        return typeof value === 'number' ? Math.round(value * 100) / 100 : value
      }))])
  }

  return (
    <>
      <PageHeader title="Reports" description={range.label} actions={<><RangePicker range={range} /><Button onClick={exportCsv} disabled={!loads.length}><Download /> Export CSV</Button></>} />
      <Tabs value={report} onValueChange={(v) => range.set({ report: v })} className="gap-4">
        <div className="overflow-x-auto"><TabsList>{REPORTS.map((r) => <TabsTrigger key={r.id} value={r.id}>{r.label}</TabsTrigger>)}</TabsList></div>
        <TabsContent value={report}>
      {report === 'revenue' && (
        <Panel className="mb-4" title={`Revenue before tax: ${formatMoney(revenueOf(loads))}`}>
          <RevenueChart from={range.from} to={range.to} points={earned.map((l) => ({ date: dateKey(l.scheduled_pickup), revenue: l.subtotal }))} />
        </Panel>
      )}
      {report === 'loads'
        ? <DataTable key="loads" columns={loadColumns} rows={loads} loading={query.isLoading} searchLabel="Search loads" onRowClick={(l) => navigate(`/loads/${l.id}`)} />
        : <DataTable key={report} columns={groupColumns} rows={groups} loading={query.isLoading} />}
      {report !== 'loads' && <p className="text-muted-foreground mt-2 text-xs">Load counts exclude cancelled loads. Amounts, hours and distance cover completed, invoiced and paid loads.</p>}
        </TabsContent>
      </Tabs>
    </>
  )
}
