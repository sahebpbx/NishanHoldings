import { Calculator, Check, Download, Loader2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useConfirm } from '@/components/app/confirm'
import { Field } from '@/components/app/Field'
import { EmptyState, Loading, PageHeader, Panel } from '@/components/app/page'
import { Chip } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCompany } from '@/features/loads/data'
import { backend } from '@/lib/backend'
import { addDays, dateKey, downloadCsv, formatDate, formatMoney, formatNumber } from '@/lib/format'
import { useAction, useList } from '@/lib/queries'
import type { PayItem, PayRun } from '@/lib/types'
import { cn } from '@/lib/utils'

export default function DriverPay() {
  const runs = useList<PayRun>('pay_runs', { order: { column: 'run_number', ascending: false } })
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('run') ?? runs.data?.[0]?.id
  const run = runs.data?.find((r) => r.id === selectedId)
  const items = useList<PayItem>('v_pay_items', { eq: { pay_run_id: selectedId }, order: { column: 'actual_finish' } }, !!selectedId)
  const unit = useCompany()?.distance_unit ?? 'km'
  const [from, setFrom] = useState(addDays(dateKey(), -13))
  const [to, setTo] = useState(dateKey())
  const confirm = useConfirm()

  const calculate = useAction(async () => {
    const created = await backend.rpc<PayRun>('create_pay_run', { p_period_start: from, p_period_end: to })
    setParams({ run: created.id })
    return created
  }, { success: 'Draft pay run calculated' })
  const approve = useAction((id: string) => backend.rpc('approve_pay_run', { p_pay_run_id: id }), { success: 'Pay run approved' })
  const discard = useAction(async (id: string) => {
    await backend.remove('pay_runs', id)
    setParams({})
  }, { success: 'Draft discarded' })

  const mine = items.data?.filter((i) => i.pay_run_id === selectedId) ?? []
  const drivers = [...new Set(mine.map((i) => i.driver_name))].sort().map((name) => {
    const rows = mine.filter((i) => i.driver_name === name)
    return { name, rows, units: rows.reduce((s, i) => s + Math.round(i.units * 100), 0) / 100, amount: rows.reduce((s, i) => s + Math.round(i.amount * 100), 0) / 100 }
  })
  const unitOf = (type: PayItem['pay_type']) => (type === 'hourly' ? 'h' : unit)

  const exportCsv = () => downloadCsv(`${run!.run_number}.csv`, [
    ['Pay run', 'Driver', 'Load', 'Finished', 'Pay type', 'Units', 'Unit', 'Rate', 'Gross pay'],
    ...mine.map((i) => [run!.run_number, i.driver_name, i.load_number, i.actual_finish ? dateKey(i.actual_finish) : '', i.pay_type, i.units, unitOf(i.pay_type), i.rate, i.amount]),
  ])

  return (
    <>
      <PageHeader title="Driver pay" description="Hours or distance from completed loads, at each driver's rate." />
      <p className="bg-muted mb-4 rounded-lg p-3 text-sm font-medium">Gross pay only. Deductions are handled in payroll software.</p>
      <Panel className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From">{(id) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="To">{(id) => <Input id={id} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
          <Button disabled={calculate.isPending || !from || !to} onClick={() => calculate.mutate(undefined)}>
            {calculate.isPending ? <Loader2 className="animate-spin" /> : <Calculator />} Calculate pay
          </Button>
          <p className="text-muted-foreground text-xs">Loads already on a pay run are skipped.</p>
        </div>
      </Panel>

      {runs.isLoading ? <Loading /> : !runs.data?.length ? <Panel><EmptyState title="No pay runs yet" hint="Pick a date range and calculate." /></Panel> : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label="Pay runs" className="space-y-1.5">
            {runs.data.map((r) => (
              <button key={r.id} type="button" onClick={() => setParams({ run: r.id })} aria-current={r.id === selectedId || undefined}
                className={cn('bg-card w-full rounded-xl border p-3 text-left text-sm', r.id === selectedId && 'border-primary ring-primary ring-1')}>
                <span className="flex items-center justify-between font-semibold">{r.run_number}<Chip tone={r.status === 'approved' ? 'good' : 'warn'}>{r.status === 'approved' ? 'Approved' : 'Draft'}</Chip></span>
                <span className="text-muted-foreground mt-1 block text-xs">{formatDate(r.period_start)} to {formatDate(r.period_end)}</span>
                <span className="mt-1 block tabular-nums">{formatMoney(r.total)}</span>
              </button>
            ))}
          </nav>
          {run && (
            <Panel title={`${run.run_number} · ${formatMoney(run.total)} gross`} actions={
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={!mine.length} onClick={exportCsv}><Download /> CSV</Button>
                {run.status === 'draft' && <>
                  <Button size="sm" disabled={approve.isPending} onClick={async () => {
                    if (await confirm({ title: `Approve ${run.run_number}?`, description: `${formatMoney(run.total)} gross for ${drivers.length} drivers. An approved run cannot be changed.`, action: 'Approve' })) approve.mutate(run.id)
                  }}><Check /> Approve</Button>
                  <Button size="sm" variant="ghost" disabled={discard.isPending} onClick={async () => {
                    if (await confirm({ title: 'Discard this draft?', description: 'Its loads become available for another pay run.', action: 'Discard', destructive: true })) discard.mutate(run.id)
                  }}><Trash2 /> Discard</Button>
                </>}
              </div>
            }>
              {items.isLoading ? <Loading /> : (
                <div className="space-y-2">
                  {drivers.map((d) => (
                    <details key={d.name} className="rounded-lg border">
                      <summary className="flex cursor-pointer items-center justify-between gap-3 p-3 text-sm">
                        <span className="font-medium">{d.name}</span>
                        <span className="text-muted-foreground ml-auto tabular-nums">{d.rows.length} {d.rows.length === 1 ? 'load' : 'loads'} · {formatNumber(d.units, 2)} {unitOf(d.rows[0].pay_type)} × ${d.rows[0].rate}</span>
                        <span className="w-24 text-right font-semibold tabular-nums">{formatMoney(d.amount)}</span>
                      </summary>
                      <Table>
                        <TableHeader><TableRow><TableHead>Load</TableHead><TableHead>Finished</TableHead><TableHead className="text-right">{d.rows[0].pay_type === 'hourly' ? 'Hours' : 'Distance'}</TableHead><TableHead className="text-right">Rate</TableHead><TableHead className="text-right">Pay</TableHead></TableRow></TableHeader>
                        <TableBody>
                          {d.rows.map((i) => (
                            <TableRow key={i.id}><TableCell>{i.load_number}</TableCell><TableCell>{formatDate(i.actual_finish ? dateKey(i.actual_finish) : null)}</TableCell>
                              <TableCell className="text-right">{formatNumber(i.units, 2)} {unitOf(i.pay_type)}</TableCell><TableCell className="text-right">${i.rate}</TableCell><TableCell className="text-right">{formatMoney(i.amount)}</TableCell></TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </details>
                  ))}
                </div>
              )}
            </Panel>
          )}
        </div>
      )}
    </>
  )
}
