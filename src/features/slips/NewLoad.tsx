import { FileUp, Keyboard, Loader2, PenLine, Printer, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import type { ReadSlipResponse, SlipReading } from '../../../supabase/functions/_shared/slip'
import { FormSheet } from '@/components/app/FormSheet'
import { PageHeader, Panel } from '@/components/app/page'
import { Chip } from '@/components/app/status'
import { Button } from '@/components/ui/button'
import { useClients, useDrivers, useTrucks } from '@/features/loads/data'
import { emptyLoad, formToRow, type LoadFormValues } from '@/features/loads/form'
import { LoadForm, type FieldFlags } from '@/features/loads/LoadForm'
import { SlipViewer } from '@/features/loads/SlipViewer'
import { useClientFields } from '@/features/records/clientFields'
import { readText } from '@/features/ocr/engine'
import { parseSlip } from '@/features/ocr/parseSlip'
import { brand } from '@/config/brand'
import { backend } from '@/lib/backend'
import type { Row } from '@/lib/backend/types'
import { friendlyError } from '@/lib/errors'
import { dateKey, formatMoney } from '@/lib/format'
import { useAction } from '@/lib/queries'
import type { Client, Load } from '@/lib/types'
import { cn } from '@/lib/utils'
import { checkSlipFile, downscale, sha256 } from './files'
import { ERROR_MESSAGES, readingToForm } from './reading'
import { drawSample, SAMPLE_LABELS, sampleReading, type SampleKind } from './samples'

interface Slip { file: File; url: string; path: string }
interface Review {
  slip: Slip | null
  source: 'live' | 'sample' | 'ocr' | 'manual'
  reading: SlipReading | null
  values: LoadFormValues
  flags: FieldFlags
  notes: string[]
  matches: Client[]
  amount: number | null
  message?: string
}

const manual = (slip: Slip | null, message?: string): Review => ({
  slip, source: 'manual', reading: null, values: { ...emptyLoad }, flags: {}, notes: [], matches: [], amount: null, message,
})

/** The bundled files in /samples count as samples only when byte-identical */
async function bundledSample(file: File): Promise<SlipReading | null> {
  const manifest = await fetch('/samples/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
  if (!manifest) return null
  const hash = await sha256(file)
  for (const kind of ['printed', 'handwritten'] as const)
    if (manifest[kind]?.sha256 === hash) return sampleReading(kind, manifest[kind].date)
  return null
}

export default function NewLoad() {
  const navigate = useNavigate()
  const clients = useClients()
  const trucks = useTrucks()
  const drivers = useDrivers()
  const clientFields = useClientFields()
  const [review, setReview] = useState<Review | null>(null)
  const [busy, setBusy] = useState('')
  const [over, setOver] = useState(false)
  const [newClient, setNewClient] = useState(false)
  const pickClient = useRef<(id: string) => void>(() => {})
  const attempt = useRef(0)
  const ready = !!(clients.data && trucks.data && drivers.data)

  useEffect(() => () => { if (review?.slip) URL.revokeObjectURL(review.slip.url) }, [review?.slip])

  const toReview = (slip: Slip, reading: SlipReading, source: 'live' | 'sample' | 'ocr'): Review => {
    const mapped = readingToForm(reading, { clients: clients.data!, trucks: trucks.data!, drivers: drivers.data! })
    return { slip, source, reading, ...mapped, matches: mapped.matches.map((m) => m.client) }
  }

  const process = async (file: File, sample?: SampleKind) => {
    const problem = checkSlipFile(file)
    if (problem) return toast.error(problem)
    const current = ++attempt.current
    const cancelled = () => current !== attempt.current
    let slip: Slip | null = null
    try {
      setBusy('Saving the original…')
      const reduced = await downscale(file)
      const folder = crypto.randomUUID()
      const path = `${folder}/${file.name.replace(/[^\w.-]+/g, '_').slice(-80)}`
      // The original is stored before anything reads it, and is never overwritten
      await backend.upload('slips', path, file)
      if (reduced) await backend.upload('slips', `${folder}/reading.jpg`, reduced)
      slip = { file, path, url: URL.createObjectURL(file) }

      setBusy('Reading the slip…')
      const response = await Promise.race([
        backend.invoke<ReadSlipResponse>('read-slip', { path: reduced ? `${folder}/reading.jpg` : path }),
        new Promise<ReadSlipResponse>((resolve) => setTimeout(() => resolve({ error: 'timeout' }), 120_000)),
      ])
      if (cancelled()) return
      if (response.reading) return setReview(toReview(slip, response.reading, 'live'))
      if (response.error === 'not_configured') {
        const canned = sample ? sampleReading(sample, dateKey()) : await bundledSample(file)
        if (canned) return setReview(toReview(slip, canned, 'sample'))
        // No reading service is set up, so the text is read here in the browser
        setBusy('Reading the slip on this device…')
        const scanned = await readText(file).then((lines) => parseSlip(lines, brand.name)).catch(() => null)
        if (cancelled()) return
        return setReview(scanned?.found ? toReview(slip, scanned.reading, 'ocr') : manual(slip, ERROR_MESSAGES.unreadable))
      }
      setReview(manual(slip, ERROR_MESSAGES[response.error ?? 'service']))
    } catch (error) {
      if (cancelled()) return
      const message = friendlyError(error)
      setReview(manual(slip, slip ? `${message} Enter the details below.` : `The file could not be saved: ${message} You can still enter the load by hand.`))
    } finally {
      if (!cancelled()) setBusy('')
    }
  }

  const trySample = async (kind: SampleKind) => {
    try {
      setBusy('Preparing the sample…')
      await process(await drawSample(kind, dateKey()), kind)
    } catch (error) {
      setBusy('')
      toast.error(friendlyError(error))
    }
  }

  const save = useAction(async (values: LoadFormValues) => {
    const load = await backend.insert<Load>('loads', formToRow(values) as Row)
    if (review?.slip) {
      try {
        await backend.insert('load_documents', {
          load_id: load.id, kind: 'slip', file_path: review.slip.path, file_name: review.slip.file.name, mime_type: review.slip.file.type,
          raw_reading: review.reading, confirmed_values: values, reading_source: review.source,
        })
      } catch (error) {
        toast.error(`The load was saved, but the slip could not be linked: ${friendlyError(error)}`)
      }
    }
    toast.success(`Load ${load.load_number} created`)
    navigate(`/dispatch?date=${values.scheduled_pickup.slice(0, 10)}`)
  })
  const createClient = useAction((row: Row) => backend.insert<Client>('clients', row), { success: 'Client created' })

  const restart = () => {
    attempt.current++
    setBusy('')
    setReview(null)
  }

  if (busy) return (
    <div role="status" className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <Loader2 aria-hidden className="text-primary size-10 animate-spin" />
      <p className="text-lg font-medium">{busy}</p>
      <p className="text-muted-foreground text-sm">Nothing is saved as a load until you confirm it.</p>
      <Button variant="ghost" onClick={() => { attempt.current++; setBusy(''); setReview(manual(null)) }}>Enter by hand instead</Button>
    </div>
  )

  if (!review) return (
    <>
      <PageHeader title="New load" description="Start from the client's slip, or type the details in." />
      <div className="mx-auto max-w-2xl space-y-4">
        <label
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const file = e.dataTransfer.files[0]; if (file && ready) void process(file) }}
          className={cn('bg-card hover:border-primary focus-within:ring-ring flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-12 text-center transition-colors focus-within:ring-2', over && 'border-primary bg-primary/10')}
        >
          <span className="bg-primary/15 rounded-full p-4"><FileUp aria-hidden className="text-link size-8" /></span>
          <span className="text-lg font-semibold">Upload a slip</span>
          <span className="text-muted-foreground text-sm">Drop a photo or PDF here, or click to choose. JPG, PNG, WebP or PDF, up to 10 MB.</span>
          <input type="file" className="sr-only" accept="image/*,application/pdf" disabled={!ready} data-testid="slip-input"
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void process(file) }} />
        </label>
        <Panel title="No slip handy?">
          <div className="flex flex-wrap gap-2">
            {(['printed', 'handwritten'] as const).map((kind) => (
              <Button key={kind} variant="outline" disabled={!ready} onClick={() => void trySample(kind)}>
                {kind === 'printed' ? <Printer /> : <PenLine />}{SAMPLE_LABELS[kind]}
              </Button>
            ))}
            <Button variant="ghost" className="ml-auto" onClick={() => setReview(manual(null))}><Keyboard /> Enter manually</Button>
          </div>
          <p className="text-muted-foreground mt-3 text-xs">Samples are fictional and dated today.</p>
        </Panel>
      </div>
    </>
  )

  const clientName = review.reading?.client_name.value
  return (
    <>
      <PageHeader
        title={review.reading ? 'Check the slip' : 'New load'}
        description={review.reading ? 'Fields in amber need a second look. Nothing is saved until you confirm.' : 'Enter the load details.'}
        actions={<>
          {review.source === 'sample' && <Chip tone="warn" className="text-sm"><Sparkles aria-hidden className="size-4" />Sample reading</Chip>}
          {review.source === 'live' && <Chip tone="info">Read by Claude</Chip>}
          {review.source === 'ocr' && <Chip tone="warn">Read on this device (OCR)</Chip>}
          <Button variant="outline" onClick={restart}>Start over</Button>
        </>}
      />
      {review.message && <p role="alert" className="bg-warning-bg text-warning border-warning-border mb-4 rounded-lg border p-3 text-sm">{review.message}</p>}
      <div className={cn('grid grid-cols-1 items-start gap-4', review.slip && 'xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]')}>
        {review.slip && (
          <div className="xl:sticky xl:top-18">
            <SlipViewer url={review.slip.url} mimeType={review.slip.file.type} name={review.slip.file.name} />
          </div>
        )}
        <Panel className={cn(!review.slip && 'mx-auto max-w-3xl')}>
          {(review.notes.length > 0 || review.amount != null || review.reading) && (
            <ul className="text-muted-foreground mb-4 space-y-1 text-sm">
              {review.amount != null && <li>Amount written on the slip: <strong className="text-foreground">{formatMoney(review.amount)}</strong> (compare with the subtotal below)</li>}
              {review.source === 'ocr' && <li>Signature: not checked. Look at the slip.</li>}
              {review.reading && review.source !== 'ocr' && <li>Signature: {review.reading.signature_present.value == null ? 'unclear' : review.reading.signature_present.value ? 'present' : 'not found'}</li>}
              {review.notes.map((note) => <li key={note} className="text-warning">{note}</li>)}
            </ul>
          )}
          <LoadForm
            key={review.slip?.path ?? 'manual'}
            defaults={review.values}
            flags={review.flags}
            submitLabel={review.reading ? 'Confirm and create load' : 'Create load'}
            onSubmit={(values) => save.mutateAsync(values)}
            clientHelp={({ client_id, setClient }) => {
              pickClient.current = setClient
              if (client_id || !review.reading) return null
              return (
                <div className="space-y-1.5 pt-1.5 text-sm">
                  <p className="text-warning">{clientName ? `Slip says “${clientName}”.` : 'No client name could be read.'}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {review.matches.map((m) => <Button key={m.id} type="button" size="sm" variant="outline" onClick={() => setClient(m.id)}>{m.business_name}</Button>)}
                    <Button type="button" size="sm" variant="ghost" onClick={() => setNewClient(true)}>Create new client</Button>
                  </div>
                </div>
              )
            }}
          />
        </Panel>
      </div>
      <FormSheet open={newClient} onOpenChange={setNewClient} title="New client" fields={clientFields} record={{ business_name: clientName ?? '', province: 'ON', tax_setting: 'standard' }}
        onSave={async (row) => {
          const client = await createClient.mutateAsync(row)
          await clients.refetch()
          pickClient.current(client.id)
        }} />
    </>
  )
}
