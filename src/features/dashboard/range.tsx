import { useSearchParams } from 'react-router'
import { NativeSelect } from '@/components/app/NativeSelect'
import { Input } from '@/components/ui/input'
import { addDays, dateKey, formatDate, fromInputDateTime } from '@/lib/format'

export const PRESETS = [
  { id: 'today', label: 'Today', from: 0, to: 0 },
  { id: 'next14', label: 'Next 14 days', from: 0, to: 14 },
  { id: 'last7', label: 'Last 7 days', from: -6, to: 0 },
  { id: 'last30', label: 'Last 30 days', from: -29, to: 0 },
  { id: 'last90', label: 'Last 90 days', from: -89, to: 0 },
  { id: 'all', label: 'Past 90 and next 14 days', from: -90, to: 14 },
]

/** Date range kept in the address bar, so it survives refresh and can be shared */
export function useRange(fallback = 'last30') {
  const [params, setParams] = useSearchParams()
  const preset = params.get('range') ?? fallback
  const found = PRESETS.find((p) => p.id === preset)
  const today = dateKey()
  const from = found ? addDays(today, found.from) : params.get('from') || addDays(today, -29)
  const to = found ? addDays(today, found.to) : params.get('to') || today
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) next.set(k, v)
    setParams(next, { replace: true })
  }
  return {
    preset: found ? preset : 'custom', from, to, set,
    label: `${formatDate(from)} to ${formatDate(to)}`,
    query: { gte: { scheduled_pickup: fromInputDateTime(`${from}T00:00`) }, lte: { scheduled_pickup: fromInputDateTime(`${to}T23:59`) } },
  }
}

export function RangePicker({ range }: { range: ReturnType<typeof useRange> }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect aria-label="Date range" className="w-56" value={range.preset}
        onChange={(e) => range.set(e.target.value === 'custom' ? { range: 'custom', from: range.from, to: range.to } : { range: e.target.value })}>
        {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        <option value="custom">Custom dates</option>
      </NativeSelect>
      {range.preset === 'custom' && (
        <>
          <Input type="date" aria-label="From date" className="bg-card w-40" value={range.from} max={range.to} onChange={(e) => e.target.value && range.set({ from: e.target.value })} />
          <Input type="date" aria-label="To date" className="bg-card w-40" value={range.to} min={range.from} onChange={(e) => e.target.value && range.set({ to: e.target.value })} />
        </>
      )}
    </div>
  )
}
