import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Field } from '@/components/app/Field'
import { NativeSelect } from '@/components/app/NativeSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatMoney, formatPercent, fromInputDateTime } from '@/lib/format'
import { useLoadWarnings } from './actions'
import { useClients, useCompany, useDrivers, useTaxRates, useTrailers, useTrucks } from './data'
import { addHours, loadSchema, type LoadFormValues } from './form'

export type Confidence = 'high' | 'medium' | 'low' | 'unreadable' | 'unmatched'
export type FieldFlags = Partial<Record<keyof LoadFormValues, Confidence>>

const FLAG_HINT: Record<Confidence, string | undefined> = {
  high: undefined,
  medium: 'Check this: read with medium confidence',
  low: 'Check this: read with low confidence',
  unreadable: 'Not read from the slip',
  unmatched: 'Choose the matching client below',
}

interface Props {
  defaults: LoadFormValues
  flags?: FieldFlags
  onSubmit: (values: LoadFormValues) => Promise<unknown>
  submitLabel: string
  editing?: boolean
  locked?: boolean
  /** Rendered beside the client field, e.g. match suggestions from a slip */
  clientHelp?: (values: { client_id: string; setClient: (id: string) => void }) => ReactNode
  onCancel?: () => void
}

export function LoadForm({ defaults, flags = {}, onSubmit, submitLabel, editing, locked, clientHelp, onCancel }: Props) {
  const clients = useClients().data ?? []
  const rates = useTaxRates().data ?? []
  const drivers = useDrivers().data ?? []
  const trucks = useTrucks().data ?? []
  const trailers = useTrailers().data ?? []
  const unit = useCompany()?.distance_unit ?? 'km'
  const warningsFor = useLoadWarnings()
  // A double-click can arrive before the button re-renders as disabled
  const saving = useRef(false)
  const form = useForm<LoadFormValues>({ resolver: zodResolver(loadSchema), defaultValues: defaults })
  const { register, formState: { errors, isSubmitting }, setValue, getValues, control } = form
  const values = useWatch({ control }) as LoadFormValues

  /** Client defaults fill only empty fields, so values read from a slip are never replaced */
  const applyClient = (id: string) => {
    const client = clients.find((c) => c.id === id)
    if (!client) return
    if (!getValues('price') && client.default_price != null) setValue('price', String(client.default_price), { shouldValidate: true })
    if (!editing) {
      setValue('dest_province', client.province)
      setValue('pickup_province', client.province)
    }
  }
  const setClient = (id: string) => {
    setValue('client_id', id, { shouldValidate: true })
    applyClient(id)
  }
  useEffect(() => {
    if (defaults.client_id && clients.length) applyClient(defaults.client_id)
    // Runs once the client list arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients.length])

  const client = clients.find((c) => c.id === values.client_id)
  const rate = client?.tax_setting === 'zero_rated' ? { rate: 0, tax_type: 'zero_rated' } : rates.find((r) => r.province === values.dest_province)
  const subtotal = Math.round(Number(values.price || 0) * Number(values.quantity || 0) * 100) / 100
  const tax = Math.round(subtotal * (rate?.rate ?? 0) * 100) / 100
  const warnings = values.scheduled_pickup ? warningsFor({
    weight: values.weight ? Number(values.weight) : null, weight_unit: values.weight_unit,
    scheduled_pickup: fromInputDateTime(values.scheduled_pickup),
    driver_id: values.driver_id || null, truck_id: values.truck_id || null, trailer_id: values.trailer_id || null,
  }) : []

  const field = (name: keyof LoadFormValues, label: string, control: (id: string) => ReactNode, className?: string) => {
    const flag = flags[name]
    return (
      <Field label={label} error={errors[name]?.message} hint={flag && FLAG_HINT[flag]} warn={!!flag && flag !== 'high'} className={className}>
        {control}
      </Field>
    )
  }
  const input = (name: keyof LoadFormValues, label: string, props: React.ComponentProps<'input'> = {}, className?: string) =>
    field(name, label, (id) => <Input id={id} {...props} {...register(name)} />, className)
  const select = (name: keyof LoadFormValues, label: string, options: { value: string; label: string }[], blank?: string, disabled?: boolean) =>
    field(name, label, (id) => (
      <NativeSelect id={id} disabled={disabled} {...register(name)}>
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </NativeSelect>
    ))

  const provinces = rates.map((r) => ({ value: r.province, label: r.province }))
  const available = <T extends { id: string; archived_at: string | null }>(list: T[], current: string) => list.filter((r) => !r.archived_at || r.id === current)
  const yesNo = [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }]
  const section = (title: string) => <h3 className="text-muted-foreground mt-2 border-b pb-1 text-xs font-semibold tracking-wide uppercase sm:col-span-2">{title}</h3>

  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      // Native select options load after the form mounts, so re-apply stored values when they arrive
      key={`${clients.length > 0}-${rates.length > 0}-${drivers.length > 0}-${trucks.length > 0}-${trailers.length > 0}`}
      onSubmit={(event) => void form.handleSubmit(async (v) => {
        if (saving.current) return
        saving.current = true
        try {
          await onSubmit(v)
        } catch {
          // Reported by the caller; keep what was typed
          saving.current = false
        }
      })(event)}
    >
      {section('Order')}
      <div className="space-y-2">
        {field('client_id', 'Client *', (id) => (
          <NativeSelect id={id} disabled={locked} {...register('client_id', { onChange: (e) => applyClient(e.target.value) })}>
            <option value="">Choose a client</option>
            {available(clients, values.client_id).map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}
          </NativeSelect>
        ))}
        {clientHelp?.({ client_id: values.client_id, setClient })}
      </div>
      {input('slip_number', 'Client slip number')}
      {input('pickup_address', 'Pickup location *')}
      {select('pickup_province', 'Pickup province', provinces)}
      {input('dest_address', 'Destination *')}
      {select('dest_province', 'Destination province (sets tax)', provinces, undefined, locked)}
      {field('scheduled_pickup', 'Scheduled pickup *', (id) => (
        <Input id={id} type="datetime-local" {...register('scheduled_pickup', {
          onChange: (e) => { if (e.target.value && (!getValues('scheduled_delivery') || getValues('scheduled_delivery') <= e.target.value)) setValue('scheduled_delivery', addHours(e.target.value, 2)) },
        })} />
      ))}
      {input('scheduled_delivery', 'Scheduled delivery *', { type: 'datetime-local' })}

      {section('Material and price')}
      {input('material', 'Material')}
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        {input('weight', 'Weight or volume', { inputMode: 'decimal' })}
        {select('weight_unit', 'Unit', [{ value: 't', label: 't' }, { value: 'kg', label: 'kg' }, { value: 'm3', label: 'm³' }])}
      </div>
      {input('quantity', 'Number of loads *', { inputMode: 'decimal', disabled: locked })}
      {input('distance', `Distance (${unit})`, { inputMode: 'decimal' })}
      {input('price', 'Price per load ($) *', { inputMode: 'decimal', disabled: locked })}
      <div className="bg-muted rounded-lg p-3 text-sm tabular-nums">
        <p className="flex justify-between"><span className="text-muted-foreground">Subtotal</span>{formatMoney(subtotal)}</p>
        <p className="flex justify-between"><span className="text-muted-foreground">{rate?.tax_type === 'zero_rated' ? 'Zero-rated' : `${rate?.tax_type ?? 'Tax'} ${formatPercent(rate?.rate)}`}</span>{formatMoney(tax)}</p>
        <p className="mt-1 flex justify-between border-t pt-1 font-semibold"><span>Total</span>{formatMoney(subtotal + tax)}</p>
      </div>

      {section('Crew and equipment')}
      {select('driver_id', 'Driver', available(drivers, values.driver_id).map((d) => ({ value: d.id, label: d.full_name })), 'Not assigned', locked)}
      {select('truck_id', 'Truck', available(trucks, values.truck_id).map((t) => ({ value: t.id, label: `${t.unit_no} · ${t.type}` })), 'Not assigned')}
      {select('trailer_id', 'Trailer (optional)', available(trailers, values.trailer_id).map((t) => ({ value: t.id, label: `${t.unit_no} · ${t.type}` })), 'None')}
      {warnings.length > 0 && (
        <p role="status" className="bg-warning-bg text-warning flex gap-2 rounded-lg p-3 text-sm sm:col-span-2">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />{warnings.join('. ')}
        </p>
      )}
      {editing && input('actual_start', 'Actual start', { type: 'datetime-local' })}
      {editing && input('actual_finish', 'Actual finish', { type: 'datetime-local' })}

      <details className="sm:col-span-2">
        <summary className="text-link cursor-pointer text-sm font-medium">Excess soil hauling record (optional)</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          {select('salt_impacted', 'Salt-impacted', yesNo, 'Not recorded')}
          {select('asphalt_impacted', 'Asphalt-impacted', yesNo, 'Not recorded')}
          {input('deposited_at', 'Deposited at', { type: 'datetime-local' })}
          {input('receiver_name', 'Received by')}
          {input('receiver_phone', 'Receiver phone', { type: 'tel' })}
        </div>
        <p className="text-muted-foreground mt-2 text-xs">Loading place, time and quantity are taken from the fields above.</p>
      </details>
      {field('notes', 'Notes', (id) => <Textarea id={id} {...register('notes')} />, 'sm:col-span-2')}

      <div className="flex justify-end gap-2 sm:col-span-2">
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}{submitLabel}
        </Button>
      </div>
    </form>
  )
}
