const MESSAGES: [RegExp, string][] = [
  [/loads_driver_overlap/, 'That driver is already booked for an overlapping time.'],
  [/loads_truck_overlap/, 'That truck is already booked for an overlapping time.'],
  [/loads_trailer_overlap/, 'That trailer is already booked for an overlapping time.'],
  [/invoice_items_one_active/, 'One of these loads is already on an invoice.'],
  [/scheduled_delivery > scheduled_pickup|loads_check/, 'Delivery must be after pickup.'],
  [/payments_invoice_id_cheque_number_key/, 'That cheque number is already recorded on this invoice.'],
  [/duplicate key.*unit_no/, 'That unit number is already in use.'],
  [/duplicate key.*contract_number/, 'That contract number is already in use for this client.'],
  [/violates foreign key constraint/, 'This record has history, so it can only be archived.'],
  [/permission denied|row-level security/, 'You do not have permission to do that.'],
  [/Invalid login credentials/, 'Email or password is incorrect.'],
  [/Failed to fetch|NetworkError/, 'Cannot reach the server. Check your internet connection.'],
]

export function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return MESSAGES.find(([pattern]) => pattern.test(message))?.[1] ?? message
}
