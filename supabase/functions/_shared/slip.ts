// Shared by the read-slip Edge Function and the app. Plain TypeScript, no imports.
export const SLIP_FIELDS = [
  'slip_number', 'client_name', 'date', 'start_time', 'end_time', 'pickup', 'destination', 'material', 'weight',
  'weight_unit', 'number_of_loads', 'truck_number', 'driver_name', 'amount',
] as const

export type SlipField = (typeof SLIP_FIELDS)[number]
export type SlipConfidence = 'high' | 'medium' | 'low'
export interface SlipValue { value: string | null; confidence: SlipConfidence }
export type SlipReading = Record<SlipField, SlipValue> & { signature_present: { value: boolean | null; confidence: SlipConfidence } }

export interface ReadSlipResponse {
  reading?: SlipReading
  model?: string
  error?: 'not_configured' | 'refused' | 'unreadable' | 'bad_file' | 'timeout' | 'service'
}
