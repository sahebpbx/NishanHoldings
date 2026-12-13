import { useId, type ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export function Field({ label, error, hint, warn, className, children }: {
  label: string; error?: string; hint?: ReactNode; warn?: boolean; className?: string; children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div className={cn('space-y-1.5', // A shadow draws the highlight without changing the layout
      warn && 'bg-warning-bg rounded-md shadow-[0_0_0_5px_var(--warning-bg),0_0_0_6px_var(--warning-border)]', className)} data-warn={warn || undefined}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className={cn('text-xs', warn ? 'text-warning font-medium' : 'text-muted-foreground')}>{hint}</p>}
      {error && <p role="alert" className="text-destructive text-xs">{error}</p>}
    </div>
  )
}
