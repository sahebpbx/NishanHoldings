import { brand } from '@/config/brand'
import { cn } from '@/lib/utils'

export function Logo({ light }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <img src={brand.logoUrl ?? '/favicon.svg'} alt="" className="size-9 rounded-lg ring-1 ring-white/10" />
      <span className={cn('text-[0.9375rem] leading-tight font-semibold tracking-tight whitespace-nowrap', light && 'text-white')}>{brand.name}</span>
    </div>
  )
}
