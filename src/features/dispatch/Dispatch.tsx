import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, pointerWithin, rectIntersection, useDraggable,
  useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { AlertTriangle, ArrowRight, Container, GripVertical, MapPin, Plus, Truck as TruckIcon, Undo2, User, UserPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { DataTable, type Column } from '@/components/app/DataTable'
import { NativeSelect } from '@/components/app/NativeSelect'
import { Loading, PageHeader } from '@/components/app/page'
import { STATUS, StatusBadge } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BACK, BOARD, NEXT, useLoadWarnings, useMoveLoad } from '@/features/loads/actions'
import { AssignFields } from '@/features/loads/AssignFields'
import { useDrivers, useLoads, useTrailers, useTrucks } from '@/features/loads/data'
import { addDays, dateKey, formatDateTime, formatMoney, formatNumber, formatTime, fromInputDateTime } from '@/lib/format'
import type { Load, LoadStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

type Kind = 'driver' | 'truck' | 'trailer'
type Drag = { type: 'card'; load: Load } | { type: 'resource'; kind: Kind; id: string; label: string }
const ICONS = { driver: User, truck: TruckIcon, trailer: Container }

/** Cards are dropped on columns; drivers, trucks and trailers are dropped on cards */
const collision: CollisionDetection = (args) => {
  const wanted = (args.active.data.current as Drag).type === 'card' ? 'column' : 'load'
  const filtered = { ...args, droppableContainers: args.droppableContainers.filter((c) => c.data.current?.type === wanted) }
  const hits = pointerWithin(filtered)
  return hits.length ? hits : rectIntersection(filtered)
}

function CardBody({ load, warnings, handle, actions }: { load: Load; warnings: string[]; handle?: ReactNode; actions?: ReactNode }) {
  const crew = [
    { kind: 'driver' as const, value: load.driver_name }, { kind: 'truck' as const, value: load.truck_unit }, { kind: 'trailer' as const, value: load.trailer_unit },
  ]
  return (
    <>
      <div className="flex items-center gap-1">
        {handle}
        <Link to={`/loads/${load.id}`} className="font-semibold hover:underline" draggable={false}>{load.load_number}</Link>
        <span className="text-muted-foreground ml-auto text-xs tabular-nums">{formatTime(load.scheduled_pickup)}</span>
      </div>
      <p className="mt-1 truncate text-sm font-medium">{load.client_name}</p>
      <p className="text-muted-foreground mt-1 flex items-center gap-1 text-xs"><MapPin aria-hidden className="size-3 shrink-0" /><span className="truncate">{load.pickup_address}</span></p>
      <p className="text-muted-foreground flex items-center gap-1 text-xs"><ArrowRight aria-hidden className="size-3 shrink-0" /><span className="truncate">{load.dest_address}</span></p>
      <p className="text-muted-foreground mt-1 text-xs">{[load.material, load.weight != null && `${formatNumber(load.weight)} ${load.weight_unit}`, `×${formatNumber(load.quantity)}`].filter(Boolean).join(' · ')}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {crew.map(({ kind, value }) => {
          const Icon = ICONS[kind]
          return value ? <span key={kind} className="bg-muted inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium"><Icon aria-hidden className="size-3" />{value}</span> : null
        })}
      </div>
      {warnings.length > 0 && (
        <p className="bg-warning-bg text-warning mt-2 flex gap-1.5 rounded-md p-1.5 text-xs">
          <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" /><span>{warnings.join('. ')}</span>
        </p>
      )}
      {actions}
    </>
  )
}

function LoadCard({ load, dragging }: { load: Load; dragging: Drag['type'] | null }) {
  const draggable = useDraggable({ id: `card:${load.id}`, data: { type: 'card', load } satisfies Drag })
  const droppable = useDroppable({ id: `load:${load.id}`, data: { type: 'load', load }, disabled: !BOARD.slice(0, 3).includes(load.status) })
  const warnings = useLoadWarnings()(load)
  const move = useMoveLoad()
  const next = NEXT[load.status]
  const back = BACK[load.status]

  return (
    <article
      ref={(node) => { draggable.setNodeRef(node); droppable.setNodeRef(node) }}
      aria-label={`Load ${load.load_number}, ${load.client_name}`}
      data-testid={`card-${load.load_number}`}
      onPointerDown={(e) => draggable.listeners?.onPointerDown(e)}
      onTouchStart={(e) => draggable.listeners?.onTouchStart(e)}
      className={cn(
        'bg-card animate-in fade-in zoom-in-95 cursor-grab rounded-xl border p-3 shadow-xs transition-[box-shadow,transform,opacity] duration-200 select-none hover:shadow-md',
        draggable.isDragging && 'opacity-40',
        dragging === 'resource' && BOARD.slice(0, 3).includes(load.status) && 'border-primary border-dashed',
        droppable.isOver && 'ring-primary scale-[1.02] ring-2',
      )}
    >
      <CardBody load={load} warnings={warnings}
        handle={
          <button type="button" ref={draggable.setActivatorNodeRef} {...draggable.attributes} {...draggable.listeners} className="text-muted-foreground -ml-1 touch-none rounded p-0.5" aria-label={`Drag load ${load.load_number}`}>
            <GripVertical aria-hidden className="size-4" />
          </button>
        }
        actions={
          <div className="mt-3 flex flex-wrap items-center gap-1" onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
            {BOARD.slice(0, 3).includes(load.status) && (
              <Popover>
                <PopoverTrigger asChild><Button size="xs" variant="outline"><UserPlus /> Assign</Button></PopoverTrigger>
                <PopoverContent className="w-72" onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
                  <p className="mb-3 text-sm font-semibold">Assign {load.load_number}</p>
                  <AssignFields load={load} onChange={(change) => void move(load, change)} />
                </PopoverContent>
              </Popover>
            )}
            {back && (
              <Button size="xs" variant="ghost" aria-label={`Move ${load.load_number} back to ${STATUS[back].label}`} onClick={() => void move(load, { status: back })}>
                <Undo2 /> Back
              </Button>
            )}
            {(load.status === 'invoiced' || load.status === 'payment_received') && <StatusBadge status={load.status} />}
            {next && <Button size="xs" className="ml-auto" onClick={() => void move(load, { status: next.status })}>{next.label}<ArrowRight /></Button>}
          </div>
        }
      />
    </article>
  )
}

function BoardColumn({ status, loads, dragging }: { status: LoadStatus; loads: Load[]; dragging: Drag['type'] | null }) {
  const { setNodeRef, isOver } = useDroppable({ id: status, data: { type: 'column', status } })
  return (
    <section ref={setNodeRef} aria-label={STATUS[status].label} data-testid={`column-${status}`}
      className={cn('bg-muted/60 flex w-[270px] shrink-0 flex-col rounded-2xl border border-transparent p-2 transition-colors xl:w-auto xl:min-w-0 xl:flex-1', isOver && 'border-primary bg-primary/10')}>
      <h2 className="flex items-center gap-2 px-1.5 py-1.5 text-sm font-semibold">
        <span aria-hidden className={cn('size-2 rounded-full', STATUS[status].dot)} />{STATUS[status].label}
        <span className="text-muted-foreground bg-card ml-auto rounded-full px-2 text-xs tabular-nums">{loads.length}</span>
      </h2>
      <div className="flex min-h-40 flex-1 flex-col gap-2">
        {loads.map((load) => <LoadCard key={load.id} load={load} dragging={dragging} />)}
        {!loads.length && <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-center text-xs">No loads</p>}
      </div>
    </section>
  )
}

function Resource({ kind, id, label, note, busy }: { kind: Kind; id: string; label: string; note: string; busy: boolean }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `${kind}:${id}`, data: { type: 'resource', kind, id, label } satisfies Drag })
  const Icon = ICONS[kind]
  return (
    <button type="button" ref={setNodeRef} {...listeners} {...attributes} data-testid={`resource-${label}`}
      className={cn('bg-card hover:border-primary flex w-full cursor-grab touch-none items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm transition-colors', isDragging && 'opacity-40')}>
      <Icon aria-hidden className="text-muted-foreground size-4 shrink-0" />
      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{label}</span><span className="text-muted-foreground block truncate text-xs">{note}</span></span>
      <span className={cn('flex shrink-0 items-center gap-1 text-xs', busy ? 'text-warning' : 'text-green-700 dark:text-green-400')}>
        <span aria-hidden className={cn('size-1.5 rounded-full', busy ? 'bg-amber-500' : 'bg-green-600')} />{busy ? 'Booked' : 'Free'}
      </span>
    </button>
  )
}

function ResourcePanel({ loads }: { loads: Load[] }) {
  const drivers = useDrivers().data ?? []
  const trucks = useTrucks().data ?? []
  const trailers = useTrailers().data ?? []
  const [kind, setKind] = useState<Kind>('driver')
  const booked = new Set(loads.filter((l) => l.status === 'assigned' || l.status === 'wip').flatMap((l) => [l.driver_id, l.truck_id, l.trailer_id]))
  const items = kind === 'driver'
    ? drivers.filter((d) => !d.archived_at && d.status === 'active').map((d) => ({ id: d.id, label: d.full_name, note: `${d.licence_class ?? 'No'} licence` }))
    : (kind === 'truck' ? trucks : trailers).filter((t) => !t.archived_at && t.status === 'active')
      .map((t) => ({ id: t.id, label: t.unit_no, note: `${t.type} · ${formatNumber(t.max_load_t)} t` }))
  const sorted = [...items].sort((a, b) => Number(booked.has(a.id)) - Number(booked.has(b.id)))
  return (
    <aside aria-label="Available drivers, trucks and trailers" className="bg-muted/40 rounded-2xl border p-2 lg:sticky lg:top-18 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto">
      <Tabs value={kind} onValueChange={(v) => setKind(v as Kind)}>
        <TabsList className="w-full"><TabsTrigger value="driver">Drivers</TabsTrigger><TabsTrigger value="truck">Trucks</TabsTrigger><TabsTrigger value="trailer">Trailers</TabsTrigger></TabsList>
        <TabsContent value={kind}>
          <p className="text-muted-foreground px-1 pb-2 text-xs">Drag onto a load.</p>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
            {sorted.map((item) => <Resource key={item.id} kind={kind} {...item} busy={booked.has(item.id)} />)}
          </div>
        </TabsContent>
      </Tabs>
    </aside>
  )
}

const listColumns: Column<Load>[] = [
  { header: 'Load', value: (l) => l.load_number, cell: (l) => <span className="font-medium">{l.load_number}</span> },
  { header: 'Pickup', value: (l) => l.scheduled_pickup, cell: (l) => formatDateTime(l.scheduled_pickup) },
  { header: 'Client', value: (l) => l.client_name },
  { header: 'Destination', value: (l) => l.dest_address },
  { header: 'Driver', value: (l) => l.driver_name },
  { header: 'Truck', value: (l) => l.truck_unit },
  { header: 'Slip', value: (l) => l.slip_number },
  { header: 'Status', value: (l) => l.status, cell: (l) => <StatusBadge status={l.status} /> },
  { header: 'Total', value: (l) => l.total, cell: (l) => formatMoney(l.total), align: 'right' },
]

export default function Dispatch() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'list' ? 'list' : 'board'
  const date = params.get('date') || dateKey()
  const status = params.get('status') ?? ''
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v); else next.delete(k)
    setParams(next, { replace: true })
  }
  const loads = useLoads(view === 'board'
    ? { gte: { scheduled_pickup: fromInputDateTime(`${date}T00:00`) }, lte: { scheduled_pickup: fromInputDateTime(`${date}T23:59`) } }
    : { order: { column: 'scheduled_pickup', ascending: false } })
  const navigate = useNavigate()
  const move = useMoveLoad()
  const [drag, setDrag] = useState<Drag | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDrag(null)
    if (!over) return
    const item = active.data.current as Drag
    if (item.type === 'resource') {
      const load = over.data.current!.load as Load
      void move(load, { [`${item.kind}_id`]: item.id }, `${item.label} assigned to ${load.load_number}`)
      return
    }
    const target = over.data.current!.status as LoadStatus
    const load = item.load
    if (target === load.status) return
    if (BACK[load.status] === target || NEXT[load.status]?.status === target) void move(load, { status: target })
    else if (load.status === 'unassigned' && target === 'assigned')
      toast.info('Drag a driver and a truck onto the load to assign it.')
    else toast.error(`A load cannot jump from ${STATUS[load.status].label} to ${STATUS[target].label}.`)
  }

  const dayLoads = loads.data ?? []
  return (
    <>
      <PageHeader title="Dispatch" description="Drag drivers and equipment onto loads, then move loads across the board."
        actions={<Button asChild><Link to="/loads/new"><Plus /> New load</Link></Button>} />
      <Tabs value={view} onValueChange={(v) => set({ view: v === 'board' ? '' : v })} className="gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <TabsList><TabsTrigger value="board">Board</TabsTrigger><TabsTrigger value="list">List</TabsTrigger></TabsList>
        {view === 'board' && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={() => set({ date: addDays(date, -1) })}>Previous</Button>
            <Input type="date" aria-label="Board date" value={date} onChange={(e) => set({ date: e.target.value })} className="bg-card h-8 w-40" />
            <Button variant="outline" size="sm" onClick={() => set({ date: addDays(date, 1) })}>Next</Button>
            {date !== dateKey() && <Button variant="ghost" size="sm" onClick={() => set({ date: '' })}>Today</Button>}
          </div>
        )}
      </div>

      <TabsContent value={view}>
      {view === 'list' ? (
        <DataTable columns={listColumns} loading={loads.isLoading} searchLabel="Search loads" onRowClick={(l) => navigate(`/loads/${l.id}`)}
          rows={dayLoads.filter((l) => !status || l.status === status)}
          toolbar={
            <NativeSelect aria-label="Filter by status" value={status} onChange={(e) => set({ status: e.target.value })} className="ml-auto w-48">
              <option value="">All statuses</option>
              {Object.entries(STATUS).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
            </NativeSelect>
          } />
      ) : loads.isLoading ? <Loading /> : (
        <DndContext sensors={sensors} collisionDetection={collision} onDragStart={(e: DragStartEvent) => setDrag(e.active.data.current as Drag)} onDragEnd={onDragEnd} onDragCancel={() => setDrag(null)}>
          <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
            <div className="flex gap-3 overflow-x-auto pb-2">
              {BOARD.map((column) => (
                <BoardColumn key={column} status={column} dragging={drag?.type ?? null}
                  // Invoiced and paid loads stay visible as completed work
                  loads={dayLoads.filter((l) => l.status === column || (column === 'completed' && (l.status === 'invoiced' || l.status === 'payment_received')))} />
              ))}
            </div>
            <ResourcePanel loads={dayLoads} />
          </div>
          <DragOverlay>
            {drag?.type === 'card' && <div className="bg-card w-64 rotate-2 rounded-xl border p-3 shadow-2xl"><CardBody load={drag.load} warnings={[]} /></div>}
            {drag?.type === 'resource' && <div className="bg-sidebar w-fit rounded-lg px-3 py-2 text-sm font-medium text-white shadow-2xl">{drag.label}</div>}
          </DragOverlay>
        </DndContext>
      )}
      </TabsContent>
      </Tabs>
    </>
  )
}
