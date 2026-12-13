import type { FieldDef } from '@/components/app/FormSheet'
import { useTaxRates } from '@/features/loads/data'

export function useClientFields(): FieldDef[] {
  const rates = useTaxRates()
  return [
    { name: 'business_name', label: 'Business name', required: true, wide: true },
    { name: 'corporation_id', label: 'Corporation ID' },
    { name: 'contact_name', label: 'Contact person' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'phone', label: 'Phone', type: 'tel' },
    { name: 'address', label: 'Address', wide: true },
    { name: 'city', label: 'City' },
    { name: 'province', label: 'Province', type: 'select', required: true, default: 'ON', options: rates.data?.map((r) => ({ value: r.province, label: r.name })) ?? [] },
    { name: 'default_price', label: 'Default price per load ($)', type: 'number' },
    { name: 'tax_setting', label: 'Tax setting', type: 'select', required: true, options: [{ value: 'standard', label: 'GST/HST by destination' }, { value: 'zero_rated', label: 'Zero-rated' }] },
  ]
}
