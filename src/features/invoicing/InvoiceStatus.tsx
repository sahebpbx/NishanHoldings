import { Chip } from '@/components/app/status'
import { dateKey } from '@/lib/format'
import type { Invoice } from '@/lib/types'

export function InvoiceStatus({ invoice }: { invoice: Invoice }) {
  if (invoice.status === 'paid') return <Chip tone="good">Paid</Chip>
  if (invoice.status === 'void') return <Chip tone="neutral">Void</Chip>
  if (invoice.due_date < dateKey()) return <Chip tone="bad">Overdue</Chip>
  return <Chip tone="info">{invoice.amount_paid > 0 ? 'Part paid' : 'Awaiting payment'}</Chip>
}
