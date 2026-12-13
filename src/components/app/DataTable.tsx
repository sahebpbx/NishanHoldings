import {
  createColumnHelper, createSortedRowModel, rowSortingFeature, sortFn_alphanumeric, sortFn_basic, tableFeatures, useTable,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { EmptyState, Loading } from './page'

export interface Column<T> {
  header: string
  /** Value used for sorting and searching */
  value: (row: T) => string | number | null | undefined
  cell?: (row: T) => ReactNode
  align?: 'right'
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})
const PAGE = 25

export function DataTable<T extends object>({ columns, rows, loading, onRowClick, searchLabel = 'Search', toolbar, empty }: {
  columns: Column<T>[]; rows: T[] | undefined; loading?: boolean; onRowClick?: (row: T) => void
  searchLabel?: string; toolbar?: ReactNode; empty?: ReactNode
}) {
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)

  const data = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return rows ?? []
    return (rows ?? []).filter((row) => columns.some((c) => String(c.value(row) ?? '').toLowerCase().includes(needle)))
  }, [rows, search, columns])

  const defs = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>()
    return helper.columns(columns.map((c, i) => helper.accessor((row) => c.value(row) ?? '', {
      id: String(i),
      header: c.header,
      sortFn: data.length && typeof c.value(data[0]) === 'number' ? 'basic' : 'alphanumeric',
    })))
  }, [columns, data])

  const table = useTable({ features, columns: defs, data })
  const sorted = table.getRowModel().rows

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="flex flex-wrap items-center gap-3 border-b p-3">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search aria-hidden className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input aria-label={searchLabel} placeholder={searchLabel} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        {toolbar}
      </div>
      {loading ? (
        <div className="p-4"><Loading /></div>
      ) : !sorted.length ? (
        empty && !search ? empty : <EmptyState title="Nothing to show" hint={search ? 'No records match your search.' : undefined} />
      ) : (
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const column = columns[Number(header.column.id)]
                  const direction = header.column.getIsSorted()
                  const Icon = direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ArrowUpDown
                  return (
                    <TableHead key={header.id} aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none'} className={cn(column.align === 'right' && 'text-right')}>
                      <button type="button" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs font-medium tracking-wide uppercase" onClick={header.column.getToggleSortingHandler()}>
                        {column.header}
                        <Icon aria-hidden className={cn('size-3', !direction && 'opacity-40')} />
                      </button>
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {sorted.slice(0, limit).map((row) => (
              <TableRow
                key={row.id}
                tabIndex={onRowClick ? 0 : undefined}
                className={cn(onRowClick && 'cursor-pointer')}
                onClick={onRowClick && (() => onRowClick(row.original))}
                onKeyDown={onRowClick && ((e) => e.key === 'Enter' && e.target === e.currentTarget && onRowClick(row.original))}
              >
                {columns.map((column, i) => (
                  <TableCell key={i} className={cn('py-3', column.align === 'right' && 'text-right')}>
                    {column.cell ? column.cell(row.original) : (column.value(row.original) ?? '—')}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {sorted.length > limit && (
        <button type="button" className="text-link w-full border-t py-3 text-sm font-medium" onClick={() => setLimit(limit + PAGE)}>
          Show more ({sorted.length - limit} remaining)
        </button>
      )}
    </Card>
  )
}
