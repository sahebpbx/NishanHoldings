import type { ReadSlipResponse, SlipReading } from '../../../supabase/functions/_shared/slip'
import { emptyLoad, addHours, type LoadFormValues } from '@/features/loads/form'
import type { FieldFlags } from '@/features/loads/LoadForm'
import type { Client, Driver, Truck } from '@/lib/types'

export const ERROR_MESSAGES: Record<NonNullable<ReadSlipResponse['error']>, string> = {
  not_configured: 'Live slip reading is not set up yet, so this file was not read. It is attached to the load: enter the details below.',
  refused: 'The slip could not be processed. It is attached to the load: enter the details below.',
  unreadable: 'The slip could not be read. Try a clearer photo, or enter the details below.',
  bad_file: 'That file could not be read. Try another photo or PDF, or enter the details below.',
  timeout: 'Reading took too long. Enter the details below, or try again.',
  service: 'The reading service is unavailable right now. Enter the details below, or try again.',
}

const SUFFIXES = new Set(['inc', 'ltd', 'co', 'corp', 'corporation', 'limited', 'company', 'group', 'the'])
const tokens = (name: string) => name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t && !SUFFIXES.has(t))

/** Likely clients for a name read from a slip, best first. `exact` ignores punctuation and Inc/Ltd. */
export function matchClients(name: string | null, clients: Client[]) {
  if (!name) return []
  const wanted = tokens(name)
  return clients
    .filter((c) => !c.archived_at)
    .map((client) => {
      const have = tokens(client.business_name)
      // Abbreviations such as "Pav." count when they start a word of the client name
      const hits = wanted.filter((w) => have.some((h) => h === w || (w.length >= 3 && h.startsWith(w)))).length
      return { client, exact: wanted.join(' ') === have.join(' '), score: hits / Math.max(wanted.length, have.length, 1) }
    })
    .filter((m) => m.score >= 0.3)
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score)
    .slice(0, 3)
}

const digits = (value: string) => value.replace(/\D/g, '')

export function matchTruck(value: string | null, trucks: Truck[]) {
  if (!value) return undefined
  const found = trucks.filter((t) => !t.archived_at && (t.unit_no.toLowerCase() === value.toLowerCase() || (digits(value) && digits(t.unit_no) === digits(value))))
  return found.length === 1 ? found[0] : undefined
}

export function matchDriver(value: string | null, drivers: Driver[]) {
  if (!value) return undefined
  const wanted = value.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean)
  if (!wanted.length) return undefined
  // Every word on the slip must match, allowing an initial for the first name
  const found = drivers.filter((d) => {
    const have = d.full_name.toLowerCase().split(/\s+/)
    return !d.archived_at && wanted.every((w) => have.some((h) => (w.length === 1 ? h.startsWith(w) : h === w)))
  })
  return found.length === 1 && wanted.some((w) => w.length > 1) ? found[0] : undefined
}

const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const isTime = (v: string | null): v is string => !!v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const numeric = (v: string | null) => {
  const cleaned = v?.replace(/[$,\s]/g, '')
  return cleaned && Number.isFinite(Number(cleaned)) && Number(cleaned) >= 0 ? cleaned : ''
}

/** Turns a reading into form values. Anything missing or malformed stays empty for a person to fill. */
export function readingToForm(reading: SlipReading, context: { clients: Client[]; trucks: Truck[]; drivers: Driver[] }) {
  const flags: FieldFlags = {}
  const notes: string[] = []
  const values: LoadFormValues = { ...emptyLoad, quantity: '' }

  const apply = (field: keyof LoadFormValues, source: { value: string | null; confidence: 'high' | 'medium' | 'low' }, value: string) => {
    values[field] = value as never
    if (source.value === null ? source.confidence !== 'high' : !value) flags[field] = 'unreadable'
    else if (value) flags[field] = source.confidence
  }

  apply('slip_number', reading.slip_number, reading.slip_number.value ?? '')
  apply('pickup_address', reading.pickup, reading.pickup.value ?? '')
  apply('dest_address', reading.destination, reading.destination.value ?? '')
  apply('material', reading.material, reading.material.value ?? '')
  apply('weight', reading.weight, numeric(reading.weight.value))
  const unit = reading.weight_unit.value?.toLowerCase().replace('³', '3')
  if (unit === 't' || unit === 'kg' || unit === 'm3') apply('weight_unit', reading.weight_unit, unit)
  apply('quantity', reading.number_of_loads, numeric(reading.number_of_loads.value))

  const { date, start_time: start, end_time: end } = reading
  if (isDate(date.value) && isTime(start.value)) {
    values.scheduled_pickup = `${date.value}T${start.value}`
    flags.scheduled_pickup = date.confidence === 'high' ? start.confidence : date.confidence
    if (isTime(end.value) && end.value > start.value) {
      values.scheduled_delivery = `${date.value}T${end.value}`
      flags.scheduled_delivery = end.confidence
    } else {
      // A placeholder the person is asked to check, never presented as read from the slip
      values.scheduled_delivery = addHours(values.scheduled_pickup, 2)
      flags.scheduled_delivery = 'unreadable'
      notes.push('No end time could be read. Delivery is set two hours after pickup: check it.')
    }
  } else {
    flags.scheduled_pickup = 'unreadable'
    if (date.value || start.value) notes.push(`Slip shows date "${date.value ?? 'blank'}" and start time "${start.value ?? 'blank'}".`)
  }

  const truck = matchTruck(reading.truck_number.value, context.trucks)
  if (truck) apply('truck_id', reading.truck_number, truck.id)
  else if (reading.truck_number.value) notes.push(`Truck "${reading.truck_number.value}" on the slip does not match a truck.`)
  const driver = matchDriver(reading.driver_name.value, context.drivers)
  if (driver) apply('driver_id', reading.driver_name, driver.id)
  else if (reading.driver_name.value) notes.push(`Driver "${reading.driver_name.value}" on the slip does not match a driver.`)

  const matches = matchClients(reading.client_name.value, context.clients)
  const exact = matches.find((m) => m.exact)
  if (exact) apply('client_id', reading.client_name, exact.client.id)
  else flags.client_id = reading.client_name.value ? 'unmatched' : 'unreadable'

  const amount = numeric(reading.amount.value)
  return { values, flags, notes, matches, amount: amount ? Number(amount) : null }
}
