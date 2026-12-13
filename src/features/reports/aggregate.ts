import type { Load } from '@/lib/types'

/** Loads that have earned revenue */
export const EARNED = ['completed', 'invoiced', 'payment_received']
export const cents = (value: number) => Math.round(value * 100)

export interface Group { id: string; name: string; loads: number; revenue: number; tax: number; distance: number; hours: number }

export const hoursOf = (l: Load) => (l.actual_start && l.actual_finish ? (Date.parse(l.actual_finish) - Date.parse(l.actual_start)) / 3_600_000 : 0)

/** Sums are done in whole cents so floating point never shows in a total */
export function groupLoads(loads: Load[], key: (l: Load) => [string | null, string | null]): Group[] {
  const groups = new Map<string, Group>()
  for (const load of loads) {
    if (load.status === 'cancelled') continue
    const [id, name] = key(load)
    if (!id) continue
    const g = groups.get(id) ?? { id, name: name ?? '', loads: 0, revenue: 0, tax: 0, distance: 0, hours: 0 }
    g.loads += 1
    if (EARNED.includes(load.status)) {
      g.revenue += cents(load.subtotal)
      g.tax += cents(load.tax_amount)
      g.distance += load.distance ?? 0
      g.hours += hoursOf(load)
    }
    groups.set(id, g)
  }
  return [...groups.values()].map((g) => ({ ...g, revenue: g.revenue / 100, tax: g.tax / 100 })).sort((a, b) => b.revenue - a.revenue)
}

export const revenueOf = (loads: Load[]) => loads.filter((l) => EARNED.includes(l.status)).reduce((sum, l) => sum + cents(l.subtotal), 0) / 100
