import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import type { Row } from '@/lib/backend/types'
import { cn } from '@/lib/utils'
import { Field } from './Field'
import { NativeSelect } from './NativeSelect'

export interface FieldDef {
  name: string
  label: string
  type?: 'text' | 'email' | 'tel' | 'number' | 'date' | 'select' | 'textarea' | 'tags' | 'file' | 'password'
  required?: boolean
  options?: { value: string; label: string }[]
  default?: string
  hint?: string
  wide?: boolean
  min?: number
  step?: string
  accept?: string
  /** Highlight a value a person should check */
  warn?: boolean
}

function buildSchema(fields: FieldDef[]) {
  return z.object(Object.fromEntries(fields.map((f) => {
    let rule: z.ZodType<string> = z.string().trim()
    if (f.required) rule = z.string().trim().min(1, `${f.label} is required`)
    if (f.type === 'email') rule = rule.refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid email address')
    if (f.type === 'number') rule = rule.refine((v) => !v || (Number.isFinite(Number(v)) && Number(v) >= (f.min ?? 0)), `Enter a number of at least ${f.min ?? 0}`)
    if (f.type === 'password') rule = rule.refine((v) => v.length >= 12, 'Use at least 12 characters')
    return [f.name, rule]
  })))
}

const toText = (value: unknown) => (value == null ? '' : Array.isArray(value) ? value.join(', ') : String(value))

/** Add or edit a record in a side sheet. `onSave` receives typed values; empty fields become null. */
export function FormSheet({ open, onOpenChange, title, description, fields, record, onSave, saveLabel = 'Save' }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string
  fields: FieldDef[]; record?: object | null; onSave: (values: Row, files: Record<string, File>) => Promise<unknown>; saveLabel?: string
}) {
  const schema = useMemo(() => buildSchema(fields.filter((f) => f.type !== 'file')), [fields])
  const form = useForm<Record<string, string>>({ resolver: zodResolver(schema) as never })
  const files = useMemo(() => ({}) as Record<string, File>, [])
  const saving = useRef(false)

  useEffect(() => {
    if (!open) return
    for (const key of Object.keys(files)) delete files[key]
    const values = (record ?? {}) as Row
    form.reset(Object.fromEntries(fields.map((f) => [f.name, f.name in values ? toText(values[f.name]) : (f.default ?? (f.type === 'select' && f.required ? f.options?.[0]?.value : '') ?? '')])))
    // Reset only when the sheet opens, so a background refresh never wipes what is being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const submit = form.handleSubmit(async (values) => {
    const typed: Row = {}
    for (const f of fields) {
      if (f.type === 'file') continue
      const value = values[f.name] ?? ''
      typed[f.name] = f.type === 'tags' ? value.split(',').map((v) => v.trim()).filter(Boolean)
        : value === '' ? null : f.type === 'number' ? Number(value) : value
    }
    if (saving.current) return
    saving.current = true
    try {
      await onSave(typed, files)
      onOpenChange(false)
    } catch {
      // The caller reports the error; keep the sheet open so nothing typed is lost
    } finally {
      saving.current = false
    }
  })

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description ?? 'Fields marked * are required.'}</SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} noValidate className="grid gap-4 px-4 pb-6 sm:grid-cols-2">
          {fields.map((f) => (
            <Field key={f.name} label={f.required ? `${f.label} *` : f.label} hint={f.hint} warn={f.warn} error={form.formState.errors[f.name]?.message as string | undefined}
              className={cn((f.wide || f.type === 'textarea') && 'sm:col-span-2')}>
              {(id) => f.type === 'select' ? (
                <NativeSelect id={id} {...form.register(f.name)}>
                  {!f.required && <option value="">None</option>}
                  {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </NativeSelect>
              ) : f.type === 'textarea' ? (
                <Textarea id={id} {...form.register(f.name)} />
              ) : f.type === 'file' ? (
                <Input id={id} type="file" accept={f.accept} onChange={(e) => { const file = e.target.files?.[0]; if (file) files[f.name] = file; else delete files[f.name] }} />
              ) : (
                <Input id={id} type={f.type === 'tags' ? 'text' : (f.type ?? 'text')} step={f.step ?? (f.type === 'number' ? 'any' : undefined)} {...form.register(f.name)} />
              )}
            </Field>
          ))}
          <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
              {saveLabel}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
