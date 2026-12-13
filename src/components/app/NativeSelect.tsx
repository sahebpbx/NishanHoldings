import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** A styled native select: reliable with keyboards, touch screens and form libraries */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn('border-input bg-card focus-visible:ring-ring/40 h-9 w-full min-w-0 rounded-md border px-3 text-sm shadow-xs focus-visible:ring-[3px] disabled:opacity-60', className)}
      {...props}
    />
  )
}
