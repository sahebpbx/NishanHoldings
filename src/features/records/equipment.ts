import type { FieldDef } from '@/components/app/FormSheet'

const STATUS = [{ value: 'active', label: 'Active' }, { value: 'maintenance', label: 'In maintenance' }, { value: 'out_of_service', label: 'Out of service' }]

const common: FieldDef[] = [
  { name: 'max_load_t', label: 'Max load (t)', type: 'number', min: 0.1 },
  { name: 'capacity_m3', label: 'Capacity (m³)', type: 'number', min: 0.1 },
  { name: 'status', label: 'Status', type: 'select', required: true, options: STATUS },
  { name: 'insurance_expiry', label: 'Insurance expiry', type: 'date' },
  { name: 'inspection_expiry', label: 'Inspection expiry', type: 'date' },
]

export const truckFields: FieldDef[] = [
  { name: 'unit_no', label: 'Unit number', required: true },
  { name: 'plate', label: 'Plate', required: true },
  { name: 'make', label: 'Make' },
  { name: 'model', label: 'Model' },
  { name: 'year', label: 'Year', type: 'number', min: 1950 },
  { name: 'type', label: 'Type', required: true, default: 'Tri-axle dump' },
  ...common,
]

export const trailerFields: FieldDef[] = [
  { name: 'unit_no', label: 'Unit number', required: true },
  { name: 'plate', label: 'Plate', required: true },
  { name: 'type', label: 'Type', required: true, default: 'End dump' },
  ...common,
]
