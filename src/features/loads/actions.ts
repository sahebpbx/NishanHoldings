import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'
import { STATUS } from '@/components/app/status'
import { friendlyError } from '@/lib/errors'
import type { Load, LoadStatus } from '@/lib/types'
import { loadWarnings } from '@/lib/warnings'
import { assignmentOf, moveLoad, useDrivers, useTrailers, useTrucks, type Assignment } from './data'

/** The status one step forward or back that a person can choose directly */
export const NEXT: Partial<Record<LoadStatus, { status: LoadStatus; label: string }>> = {
  assigned: { status: 'wip', label: 'Start' },
  wip: { status: 'completed', label: 'Complete' },
}
export const BACK: Partial<Record<LoadStatus, LoadStatus>> = { assigned: 'unassigned', wip: 'assigned', completed: 'wip' }
export const BOARD: LoadStatus[] = ['unassigned', 'assigned', 'wip', 'completed']

export function useLoadWarnings() {
  const drivers = useDrivers().data
  const trucks = useTrucks().data
  const trailers = useTrailers().data
  return useCallback(
    (load: Pick<Load, 'weight' | 'weight_unit' | 'scheduled_pickup' | 'driver_id' | 'truck_id' | 'trailer_id'>) =>
      loadWarnings(load, {
        driver: drivers?.find((d) => d.id === load.driver_id),
        truck: trucks?.find((t) => t.id === load.truck_id),
        trailer: trailers?.find((t) => t.id === load.trailer_id),
      }),
    [drivers, trucks, trailers],
  )
}

// Changes to one load are applied in turn, each on top of the last, so a second pick or drag
// made while the first is still saving cannot undo it.
const saving = new Map<string, Promise<Assignment>>()

/** Applies a status or resource change, shows an Undo, and surfaces capacity and expiry warnings. */
export function useMoveLoad() {
  const client = useQueryClient()
  const warnings = useLoadWarnings()

  return useCallback(async (load: Load, change: Partial<Assignment>, message?: string) => {
    const earlier = saving.get(load.id)
    const step = (async () => {
      const before = earlier ? await earlier : assignmentOf(load)
      const next = { ...before, ...change }
      if (next.status === 'unassigned' && change.status === 'unassigned') Object.assign(next, { driver_id: null, truck_id: null, trailer_id: null })
      if (next.status === 'unassigned' && next.driver_id && next.truck_id) next.status = 'assigned'
      if (next.status === 'assigned' && (!next.driver_id || !next.truck_id)) next.status = 'unassigned'
      try {
        await moveLoad(load.id, next)
        return { before, next, error: null }
      } catch (error) {
        return { before, next, error }
      }
    })()
    const latest = step.then((r) => (r.error ? r.before : r.next))
    saving.set(load.id, latest)
    const { before, next, error } = await step
    if (error) toast.error(friendlyError(error))
    await client.invalidateQueries()
    // The screen is up to date again, so the next change can start from what it shows
    if (saving.get(load.id) === latest) saving.delete(load.id)
    if (error) return false
    const undo = async () => {
      try {
        await moveLoad(load.id, before)
        toast.success(`${load.load_number} restored`)
      } catch (error) {
        toast.error(friendlyError(error))
      }
      await client.invalidateQueries()
    }
    toast.success(message ?? (next.status !== before.status ? `${load.load_number} moved to ${STATUS[next.status].label}` : `${load.load_number} updated`), {
      action: next.status === 'cancelled' ? undefined : { label: 'Undo', onClick: () => void undo() },
      duration: 7000,
    })
    if (change.driver_id || change.truck_id || change.trailer_id) {
      for (const warning of warnings({ ...load, ...next })) toast.warning(warning, { duration: 8000 })
    }
    return true
  }, [client, warnings])
}
