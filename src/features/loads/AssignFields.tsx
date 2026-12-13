import { Field } from '@/components/app/Field'
import { NativeSelect } from '@/components/app/NativeSelect'
import type { Load } from '@/lib/types'
import { useDrivers, useTrailers, useTrucks, type Assignment } from './data'

export function AssignFields({ load, onChange }: { load: Load; onChange: (change: Partial<Assignment>) => void }) {
  const drivers = useDrivers().data ?? []
  const trucks = useTrucks().data ?? []
  const trailers = useTrailers().data ?? []
  const options = [
    { key: 'driver_id', label: 'Driver', list: drivers.filter((d) => !d.archived_at && d.status === 'active').map((d) => ({ id: d.id, text: d.full_name })) },
    { key: 'truck_id', label: 'Truck', list: trucks.filter((t) => !t.archived_at && t.status === 'active').map((t) => ({ id: t.id, text: `${t.unit_no} · ${t.type}` })) },
    { key: 'trailer_id', label: 'Trailer (optional)', list: trailers.filter((t) => !t.archived_at && t.status === 'active').map((t) => ({ id: t.id, text: `${t.unit_no} · ${t.type}` })) },
  ] as const
  return (
    <div className="space-y-3">
      {options.map(({ key, label, list }) => (
        <Field key={key} label={label}>
          {(id) => (
            <NativeSelect id={id} value={load[key] ?? ''} onChange={(e) => onChange({ [key]: e.target.value || null })}>
              <option value="">None</option>
              {list.map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
            </NativeSelect>
          )}
        </Field>
      ))}
    </div>
  )
}
