import { brand } from '@/config/brand'
import { cn } from '@/lib/utils'

/** `large` matches the headline on the login page; the sidebar is too narrow for it */
export function Logo({ light, large }: { light?: boolean; large?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2', large && 'gap-3')}>
      <img src={brand.logoUrl ?? '/favicon.svg'} alt="" className={cn('size-9 rounded-lg ring-1 ring-white/10', large && 'size-12 rounded-xl')} />
      <span className={cn('text-[0.9375rem] leading-tight font-semibold tracking-tight whitespace-nowrap', large && 'text-4xl', light && 'text-white')}>{brand.name}</span>
    </div>
  )
}
