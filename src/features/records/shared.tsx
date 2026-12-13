import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useConfirm } from '@/components/app/confirm'
import type { Column } from '@/components/app/DataTable'
import { Chip, StatusBadge } from '@/components/app/status'
import { DataTable } from '@/components/app/DataTable'
import { Button } from '@/components/ui/button'
import { backend } from '@/lib/backend'
import { daysUntil, formatDate, formatDateTime, formatMoney } from '@/lib/format'
import { useAction } from '@/lib/queries'
import type { Load } from '@/lib/types'

export const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ')

export function ExpiryChip({ date }: { date: string | null }) {
  if (!date) return <span className="text-muted-foreground">—</span>
  const days = daysUntil(date)
  if (days < 0) return <Chip tone="bad">Expired {formatDate(date)}</Chip>
  if (days <= 30) return <Chip tone="warn">Expires in {days} d</Chip>
  return <span>{formatDate(date)}</span>
}

/** Archive keeps history; delete is offered only for records nothing refers to (the database decides). */
export function ArchiveActions({ table, id, name, archived, listPath }: { table: string; id: string; name: string; archived: boolean; listPath: string }) {
  const confirm = useConfirm()
  const navigate = useNavigate()
  const archive = useAction(() => backend.update(table, id, { archived_at: archived ? null : new Date().toISOString() }), { success: archived ? 'Restored' : 'Archived' })
  const remove = useAction(async () => {
    await backend.remove(table, id)
    navigate(listPath)
  }, { success: 'Deleted' })
  return (
    <>
      <Button variant="outline" disabled={archive.isPending} onClick={async () => {
        if (archived || await confirm({ title: `Archive ${name}?`, description: 'It is hidden from lists and dispatch. Its history is kept and you can restore it.', action: 'Archive' })) archive.mutate(undefined)
      }}>
        {archived ? <ArchiveRestore /> : <Archive />}{archived ? 'Restore' : 'Archive'}
      </Button>
      <Button variant="ghost" size="icon" aria-label={`Delete ${name}`} disabled={remove.isPending} onClick={async () => {
        if (await confirm({ title: `Delete ${name} permanently?`, description: 'Only records with no history can be deleted. This cannot be undone.', action: 'Delete', destructive: true })) remove.mutate(undefined)
      }}>
        <Trash2 />
      </Button>
    </>
  )
}

export function ShowArchived({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="text-muted-foreground ml-auto flex items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-[#d98a0b]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      Show archived
    </label>
  )
}

const loadColumns: Column<Load>[] = [
  { header: 'Load', value: (l) => l.load_number, cell: (l) => <span className="font-medium">{l.load_number}</span> },
  { header: 'Pickup', value: (l) => l.scheduled_pickup, cell: (l) => formatDateTime(l.scheduled_pickup) },
  { header: 'Client', value: (l) => l.client_name },
  { header: 'Driver', value: (l) => l.driver_name },
  { header: 'Truck', value: (l) => l.truck_unit },
  { header: 'Status', value: (l) => l.status, cell: (l) => <StatusBadge status={l.status} /> },
  { header: 'Total', value: (l) => l.total, cell: (l) => formatMoney(l.total), align: 'right' },
]

export function LoadHistory({ loads, loading }: { loads: Load[] | undefined; loading: boolean }) {
  const navigate = useNavigate()
  return <DataTable columns={loadColumns} rows={loads} loading={loading} searchLabel="Search load history" onRowClick={(l) => navigate(`/loads/${l.id}`)} />
}

/** Archive or restore one row of a list inside a record page */
export function RowArchive({ table, id, name, archived }: { table: string; id: string; name: string; archived: boolean }) {
  const confirm = useConfirm()
  const archive = useAction(() => backend.update(table, id, { archived_at: archived ? null : new Date().toISOString() }), { success: archived ? 'Restored' : 'Archived' })
  return (
    <Button size="sm" variant="ghost" disabled={archive.isPending} aria-label={`${archived ? 'Restore' : 'Archive'} ${name}`}
      onClick={async (e) => {
        e.stopPropagation()
        if (archived || await confirm({ title: `Archive ${name}?`, description: 'It is hidden from this list. You can restore it later.', action: 'Archive' })) archive.mutate(undefined)
      }}>
      {archived ? <ArchiveRestore /> : <Archive />}
    </Button>
  )
}
