import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, formatDate, formatMoney } from '@/lib/format'

/** One series, so one hue and no legend. Ranges over 31 days are grouped into weeks. */
export function RevenueChart({ points, from, to }: { points: { date: string; revenue: number }[]; from: string; to: string }) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
  const step = days > 31 ? 7 : 1
  const buckets = Array.from({ length: Math.ceil(days / step) }, (_, i) => ({ date: addDays(from, i * step), cents: 0 }))
  for (const p of points) {
    const index = Math.floor((Date.parse(p.date) - Date.parse(from)) / 86_400_000 / step)
    if (buckets[index]) buckets[index].cents += Math.round(p.revenue * 100)
  }
  const data = buckets.map((b) => ({ date: b.date, revenue: b.cents / 100 }))
  const short = (d: string) => formatDate(d).replace(/,.*$/, '')

  return (
    <figure aria-label={`Revenue ${step === 7 ? 'per week' : 'per day'}`}>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="date" tickFormatter={short} tickLine={false} axisLine={false} minTickGap={24} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
          <YAxis width={52} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} tickFormatter={(v: number) => (v >= 1000 ? `$${v / 1000}k` : `$${v}`)} />
          <Tooltip cursor={{ fill: 'var(--muted)' }} isAnimationActive={false}
            content={({ active, payload }) => active && payload?.[0] ? (
              <div className="bg-popover rounded-lg border px-3 py-2 text-xs shadow-lg">
                <p className="text-muted-foreground">{step === 7 ? 'Week of ' : ''}{formatDate(payload[0].payload.date)}</p>
                <p className="text-sm font-semibold tabular-nums">{formatMoney(payload[0].payload.revenue)}</p>
              </div>
            ) : null} />
          <Bar dataKey="revenue" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  )
}
