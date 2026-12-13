import type { LoadStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

/** One colour system for every status in the app. A text label always accompanies the colour. */
export const STATUS: Record<LoadStatus, { label: string; chip: string; dot: string }> = {
  unassigned: { label: 'Unassigned', chip: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100', dot: 'bg-slate-500' },
  assigned: { label: 'Assigned', chip: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200', dot: 'bg-blue-600' },
  wip: { label: 'WIP', chip: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200', dot: 'bg-amber-500' },
  completed: { label: 'Completed', chip: 'bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200', dot: 'bg-teal-600' },
  invoiced: { label: 'Invoiced', chip: 'bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200', dot: 'bg-violet-600' },
  payment_received: { label: 'Payment received', chip: 'bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200', dot: 'bg-green-600' },
  cancelled: { label: 'Cancelled', chip: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200', dot: 'bg-red-600' },
}

const TONES = {
  good: 'bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200',
  warn: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  bad: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  info: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200',
  neutral: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
}
export type Tone = keyof typeof TONES

export function Chip({ tone = 'neutral', className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', TONES[tone], className)}>{children}</span>
}

export function StatusBadge({ status }: { status: LoadStatus }) {
  const s = STATUS[status]
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', s.chip)}>
      <span aria-hidden className={cn('size-1.5 rounded-full', s.dot)} />
      {s.label}
    </span>
  )
}
