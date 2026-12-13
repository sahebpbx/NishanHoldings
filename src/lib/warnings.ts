import { dateKey, formatDate } from './format'
import type { Driver, Load, Trailer, Truck } from './types'

export const toTonnes = (weight: number, unit: Load['weight_unit']) => (unit === 'kg' ? weight / 1000 : unit === 't' ? weight : null)

/** Advisory checks. Double-booking is blocked by the database; these only warn. */
export function loadWarnings(
  load: Pick<Load, 'weight' | 'weight_unit' | 'scheduled_pickup'>,
  { truck, trailer, driver }: { truck?: Truck | null; trailer?: Trailer | null; driver?: Driver | null },
): string[] {
  const warnings: string[] = []
  const on = dateKey(load.scheduled_pickup)
  const expired = (date: string | null | undefined, what: string) => {
    if (date && date < on) warnings.push(`${what} expired ${formatDate(date)}`)
  }
  // With a trailer the trailer carries the load, so its limit applies
  const carrier = trailer ?? truck
  if (load.weight != null && carrier?.max_load_t != null) {
    if (load.weight_unit === 'm3') {
      if (carrier.capacity_m3 != null && load.weight > carrier.capacity_m3)
        warnings.push(`${load.weight} m³ is over the ${carrier.capacity_m3} m³ capacity of ${carrier.unit_no}`)
    } else {
      const tonnes = toTonnes(load.weight, load.weight_unit)!
      if (tonnes > carrier.max_load_t) warnings.push(`${tonnes} t is over the ${carrier.max_load_t} t limit of ${carrier.unit_no}`)
    }
  }
  expired(driver?.licence_expiry, `${driver?.full_name}'s licence`)
  for (const unit of [truck, trailer]) {
    if (!unit) continue
    expired(unit.insurance_expiry, `${unit.unit_no} insurance`)
    expired(unit.inspection_expiry, `${unit.unit_no} inspection`)
    if (unit.status !== 'active') warnings.push(`${unit.unit_no} is marked ${unit.status.replaceAll('_', ' ')}`)
  }
  return warnings
}
