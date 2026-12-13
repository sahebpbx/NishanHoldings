import { CheckCircle2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Logo } from '@/components/app/Logo'
import { brand } from '@/config/brand'

const POINTS = ['Drag-and-drop dispatch with double-booking protection', 'Photograph a slip and get a pre-filled load', 'Invoices, cheques and driver pay from the same records']

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.1fr_1fr]">
      <aside className="bg-sidebar relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <div aria-hidden className="absolute -right-24 -bottom-24 size-96 rounded-full bg-[#f5a524]/10 blur-2xl" />
        <Logo light large />
        <div className="max-w-md">
          <p className="text-4xl leading-tight font-semibold tracking-tight">{brand.tagline}</p>
          <ul className="text-sidebar-foreground mt-8 space-y-3">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-3">
                <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-[#f5a524]" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden className="h-2 w-40 rounded-full bg-[repeating-linear-gradient(135deg,#f5a524_0_10px,transparent_10px_20px)]" />
      </aside>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-10 lg:hidden"><Logo /></div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-muted-foreground mt-1.5 mb-8 text-sm">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  )
}
