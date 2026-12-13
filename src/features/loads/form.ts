import { z } from 'zod'
import { fromInputDateTime, toInputDateTime } from '@/lib/format'
import type { Load } from '@/lib/types'

const number = (label: string, min = 0) =>
  z.string().refine((v) => !v || (Number.isFinite(Number(v)) && Number(v) >= min), `${label} must be at least ${min}`)

export const loadSchema = z.object({
  client_id: z.string().min(1, 'Choose a client'),
  slip_number: z.string(),
  pickup_address: z.string().trim().min(1, 'Enter the pickup location'),
  pickup_province: z.string().min(2),
  dest_address: z.string().trim().min(1, 'Enter the destination'),
  dest_province: z.string().min(2),
  scheduled_pickup: z.string().min(1, 'Enter the pickup date and time'),
  scheduled_delivery: z.string().min(1, 'Enter the delivery date and time'),
  material: z.string(),
  weight: number('Weight'),
  weight_unit: z.enum(['t', 'kg', 'm3']),
  quantity: number('Number of loads', 0.01).refine((v) => !!v, 'Enter the number of loads'),
  distance: number('Distance'),
  price: number('Price').refine((v) => !!v, 'Enter the price per load'),
  driver_id: z.string(),
  truck_id: z.string(),
  trailer_id: z.string(),
  notes: z.string(),
  salt_impacted: z.enum(['', 'true', 'false']),
  asphalt_impacted: z.enum(['', 'true', 'false']),
  deposited_at: z.string(),
  receiver_name: z.string(),
  receiver_phone: z.string(),
  actual_start: z.string(),
  actual_finish: z.string(),
}).refine((v) => !v.scheduled_pickup || !v.scheduled_delivery || v.scheduled_delivery > v.scheduled_pickup, {
  path: ['scheduled_delivery'], message: 'Delivery must be after pickup',
})

export type LoadFormValues = z.infer<typeof loadSchema>

export const emptyLoad: LoadFormValues = {
  client_id: '', slip_number: '', pickup_address: '', pickup_province: 'ON', dest_address: '', dest_province: 'ON',
  scheduled_pickup: '', scheduled_delivery: '', material: '', weight: '', weight_unit: 't', quantity: '1', distance: '', price: '',
  driver_id: '', truck_id: '', trailer_id: '', notes: '', salt_impacted: '', asphalt_impacted: '', deposited_at: '', receiver_name: '', receiver_phone: '',
  actual_start: '', actual_finish: '',
}

const text = (v: unknown) => (v == null ? '' : String(v))

export const loadToForm = (load: Load): LoadFormValues => ({
  ...(Object.fromEntries(Object.keys(emptyLoad).map((k) => [k, text(load[k as keyof Load])])) as LoadFormValues),
  scheduled_pickup: toInputDateTime(load.scheduled_pickup),
  scheduled_delivery: toInputDateTime(load.scheduled_delivery),
  deposited_at: toInputDateTime(load.deposited_at),
  actual_start: toInputDateTime(load.actual_start),
  actual_finish: toInputDateTime(load.actual_finish),
})

const orNull = (v: string) => (v.trim() === '' ? null : v.trim())
const num = (v: string) => (v === '' ? null : Number(v))
const instant = (v: string) => (v ? fromInputDateTime(v) : null)
const bool = (v: string) => (v === '' ? null : v === 'true')

/** `actuals` is included only when editing, so the database stays in charge of them for new loads */
export function formToRow(v: LoadFormValues, { actuals = false } = {}) {
  return {
    client_id: v.client_id,
    slip_number: orNull(v.slip_number),
    pickup_address: v.pickup_address.trim(),
    pickup_province: v.pickup_province,
    dest_address: v.dest_address.trim(),
    dest_province: v.dest_province,
    scheduled_pickup: fromInputDateTime(v.scheduled_pickup),
    scheduled_delivery: fromInputDateTime(v.scheduled_delivery),
    material: orNull(v.material),
    weight: num(v.weight),
    weight_unit: v.weight_unit,
    quantity: Number(v.quantity),
    distance: num(v.distance),
    price: Number(v.price),
    driver_id: orNull(v.driver_id),
    truck_id: orNull(v.truck_id),
    trailer_id: orNull(v.trailer_id),
    notes: orNull(v.notes),
    salt_impacted: bool(v.salt_impacted),
    asphalt_impacted: bool(v.asphalt_impacted),
    deposited_at: instant(v.deposited_at),
    receiver_name: orNull(v.receiver_name),
    receiver_phone: orNull(v.receiver_phone),
    ...(actuals ? { actual_start: instant(v.actual_start), actual_finish: instant(v.actual_finish) } : {}),
  }
}

/** yyyy-mm-ddThh:mm plus hours, staying in wall-clock terms */
export const addHours = (local: string, hours: number) => {
  const d = new Date(`${local}:00Z`)
  d.setUTCHours(d.getUTCHours() + hours)
  return d.toISOString().slice(0, 16)
}
