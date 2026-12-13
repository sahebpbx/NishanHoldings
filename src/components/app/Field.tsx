import { useId, type ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export function Field({ label, error, hint, warn, className, children }: {
  label: string; error?: string; hint?: ReactNode; warn?: boolean; className?: string; children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div className={cn('space-y-1.5', warn && 'bg-warning-bg border-warning-border -m-2 rounded-lg border p-2', className)} data-warn={warn || undefined}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className={cn('text-xs', warn ? 'text-warning font-medium' : 'text-muted-foreground')}>{hint}</p>}
      {error && <p role="alert" className="text-destructive text-xs">{error}</p>}
    </div>
  )
}
