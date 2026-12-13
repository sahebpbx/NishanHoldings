export type Role = 'super_admin' | 'admin' | 'driver'
export type LoadStatus = 'unassigned' | 'assigned' | 'wip' | 'completed' | 'invoiced' | 'payment_received' | 'cancelled'
export type TaxType = 'GST' | 'HST' | 'zero_rated'

export interface Profile { id: string; full_name: string; email: string; role: Role; active: boolean }
export interface Company {
  id: number; name: string; address: string | null; city: string | null; province: string; postal_code: string | null
  phone: string | null; email: string | null; gst_hst_number: string | null; timezone: string
  distance_unit: 'km' | 'mi'; invoice_prefix: string; payment_terms_days: number
}
export interface TaxRate { province: string; name: string; tax_type: TaxType; rate: number }
interface Equipment {
  id: string; unit_no: string; plate: string; type: string; max_load_t: number | null; capacity_m3: number | null
  status: 'active' | 'maintenance' | 'out_of_service'; insurance_expiry: string | null; inspection_expiry: string | null
  archived_at: string | null
}
export interface Truck extends Equipment { make: string | null; model: string | null; year: number | null }
export type Trailer = Equipment
export interface Driver {
  id: string; profile_id: string | null; full_name: string; date_of_birth: string | null; address: string | null
  phone: string | null; email: string | null; emergency_name: string | null; emergency_phone: string | null
  skills: string[]; licence_class: string | null; licence_expiry: string | null; pay_type: 'hourly' | 'distance'
  pay_rate: number; status: 'active' | 'on_leave' | 'inactive'; archived_at: string | null
}
export interface Client {
  id: string; business_name: string; corporation_id: string | null; contact_name: string | null; email: string | null
  phone: string | null; address: string | null; city: string | null; province: string; default_price: number | null
  tax_setting: 'standard' | 'zero_rated'; archived_at: string | null
}
export interface Contract {
  id: string; client_id: string; contract_number: string; signed_date: string | null; start_date: string | null
  end_date: string | null; file_path: string | null; archived_at: string | null
}
export interface Vendor {
  id: string; name: string; category: string; contact_name: string | null; phone: string | null; email: string | null
  archived_at: string | null
}
export interface Purchase {
  id: string; vendor_id: string; vendor_name: string; category: string; item: string; quantity: number; unit_cost: number
  total: number; purchase_date: string; truck_id: string | null; trailer_id: string | null; truck_unit: string | null
  trailer_unit: string | null; receipt_path: string | null; archived_at: string | null
}
export interface Load {
  id: string; load_number: string; client_id: string; status: LoadStatus
  pickup_address: string; pickup_province: string; dest_address: string; dest_province: string
  scheduled_pickup: string; scheduled_delivery: string; actual_start: string | null; actual_finish: string | null
  material: string | null; weight: number | null; weight_unit: 't' | 'kg' | 'm3'; quantity: number; distance: number | null
  price: number; tax_type: TaxType | null; tax_rate: number | null; subtotal: number; tax_amount: number; total: number
  truck_id: string | null; trailer_id: string | null; driver_id: string | null; slip_number: string | null; notes: string | null
  salt_impacted: boolean | null; asphalt_impacted: boolean | null; deposited_at: string | null
  receiver_name: string | null; receiver_phone: string | null
  client_name: string; driver_name: string | null; truck_unit: string | null; trailer_unit: string | null
  invoice_id: string | null; invoice_number: string | null
}
export interface StatusEvent {
  id: number; load_id: string; from_status: LoadStatus | null; to_status: LoadStatus
  changed_by_name: string | null; changed_at: string
}
export interface LoadDocument {
  id: string; load_id: string | null; kind: 'slip' | 'other'; file_path: string; file_name: string; mime_type: string
  raw_reading: unknown; confirmed_values: unknown; reading_source: 'live' | 'sample' | 'ocr' | 'manual' | null; created_at: string
}
export interface Invoice {
  id: string; invoice_number: string; client_id: string; client_name: string; period_start: string; period_end: string
  issue_date: string; due_date: string; subtotal: number; tax_total: number; total: number
  status: 'issued' | 'paid' | 'void'; amount_paid: number; void_reason: string | null
}
export interface InvoiceItem {
  id: string; invoice_id: string; load_id: string; description: string; quantity: number; unit_price: number
  amount: number; tax_type: TaxType; tax_rate: number; tax_amount: number; total: number
}
export interface Payment {
  id: string; invoice_id: string; cheque_number: string; payment_date: string; amount: number; cheque_path: string | null
}
export interface PayRun { id: string; run_number: string; period_start: string; period_end: string; status: 'draft' | 'approved'; total: number }
export interface PayItem {
  id: string; pay_run_id: string; driver_id: string; driver_name: string; load_number: string; load_id: string
  pay_type: 'hourly' | 'distance'; units: number; rate: number; amount: number; actual_finish: string | null
}
