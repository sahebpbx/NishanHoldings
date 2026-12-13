import {
  BarChart3, Building2, FileText, KanbanSquare, LayoutDashboard, LogOut, Menu, Moon, PlusCircle, RotateCcw, Search,
  Settings, Store, Sun, Truck, Users, Wallet,
} from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useAuth } from '@/features/auth/AuthProvider'
import { useCompany } from '@/features/loads/data'
import { backend } from '@/lib/backend'
import { dateKey, formatDate, setTimeZone } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CommandPalette } from './CommandPalette'
import { useConfirm } from './confirm'
import { Logo } from './Logo'
import { Loading } from './page'

const NAV = [
  [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }, { to: '/dispatch', label: 'Dispatch', icon: KanbanSquare }, { to: '/loads/new', label: 'New load', icon: PlusCircle }],
  [{ to: '/invoicing', label: 'Invoicing', icon: FileText }, { to: '/pay', label: 'Driver pay', icon: Wallet }, { to: '/reports', label: 'Reports', icon: BarChart3 }],
  [{ to: '/fleet', label: 'Fleet', icon: Truck }, { to: '/drivers', label: 'Drivers', icon: Users }, { to: '/clients', label: 'Clients', icon: Building2 }, { to: '/vendors', label: 'Vendors', icon: Store }],
  [{ to: '/settings', label: 'Settings', icon: Settings }],
]

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV.map((group, i) => (
        <ul key={i} className="space-y-0.5">
          {group.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'} onClick={onNavigate} className={({ isActive }) => cn(
                'text-sidebar-foreground hover:bg-sidebar-active flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:text-white',
                isActive && 'bg-sidebar-active text-white shadow-[inset_3px_0_0_#f5a524]')}>
                <Icon aria-hidden className="size-4" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      ))}
    </nav>
  )
}

export function AppShell() {
  const { profile, signOut } = useAuth()
  const [menu, setMenu] = useState(false)
  const [palette, setPalette] = useState(false)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const confirm = useConfirm()
  const company = useCompany()
  const { pathname } = useLocation()
  if (company) setTimeZone(company.timezone)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toggleTheme = () => {
    document.documentElement.classList.toggle('dark', !dark)
    localStorage.setItem('haul.theme', dark ? 'light' : 'dark')
    setDark(!dark)
  }
  const reset = async () => {
    if (await confirm({ title: 'Reset demo data?', description: 'Everything entered in this browser is replaced with a fresh set of demo records dated from today.', action: 'Reset', destructive: true }))
      await backend.resetDemo?.()
  }
  const seededOn = backend.seededOn?.()
  const stale = seededOn && seededOn !== new Date().toLocaleDateString('en-CA')

  return (
    <div className="min-h-svh lg:pl-60">
      <aside className="bg-sidebar fixed inset-y-0 left-0 z-30 hidden w-60 flex-col lg:flex">
        <div className="px-5 pt-5 pb-2"><Logo light /></div>
        <Nav />
        {backend.mode === 'local' && (
          <div className="border-sidebar-active text-sidebar-foreground border-t p-4 text-xs">
            <p className="font-medium text-[#f5a524]">Local demo mode</p>
            <p className="mt-0.5">Data stays in this browser.</p>
            <button type="button" onClick={reset} className="mt-2 inline-flex items-center gap-1.5 underline-offset-4 hover:underline">
              <RotateCcw aria-hidden className="size-3" /> Reset demo data
            </button>
          </div>
        )}
      </aside>

      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left" className="bg-sidebar w-64 gap-0 border-0 p-0 text-white">
          <SheetTitle className="px-5 pt-5"><Logo light /></SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
          <Nav onNavigate={() => setMenu(false)} />
        </SheetContent>
      </Sheet>

      <header className="bg-background/90 sticky top-0 z-20 flex h-14 items-center gap-2 border-b px-4 backdrop-blur sm:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Menu /></Button>
        <Button variant="outline" className="text-muted-foreground min-w-0 max-w-xs flex-1 shrink justify-start font-normal" onClick={() => setPalette(true)}>
          <Search aria-hidden />
          <span className="truncate">Search loads, clients, drivers</span>
          <kbd className="bg-muted ml-auto hidden rounded px-1.5 py-0.5 text-[10px] sm:inline">⌘K</kbd>
        </Button>
        <div className="ml-auto flex items-center gap-1">
          <span className="text-muted-foreground mr-2 hidden text-sm md:inline">{formatDate(dateKey())}</span>
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>{dark ? <Sun /> : <Moon />}</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="gap-2 px-2">
                <span aria-hidden className="bg-sidebar flex size-7 items-center justify-center rounded-full text-xs font-semibold text-white">{profile?.full_name.slice(0, 1) || '?'}</span>
                <span className="hidden text-sm sm:inline">{profile?.full_name.split(' (')[0]}</span>
                <span className="sr-only">Account menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>
                <p>{profile?.email}</p>
                <p className="text-muted-foreground text-xs font-normal">{profile?.role === 'super_admin' ? 'Super admin' : 'Admin'}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {backend.mode === 'local' && <DropdownMenuItem onSelect={reset}><RotateCcw /> Reset demo data</DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => void signOut()}><LogOut /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {stale && (
        <p role="status" className="bg-warning-bg text-warning border-warning-border border-b px-6 py-2 text-sm">
          Demo data was created on {formatDate(seededOn)}. <Link to="#" onClick={reset} className="font-semibold underline">Reset it</Link> so today has loads.
        </p>
      )}
      <main key={pathname} className="animate-in fade-in mx-auto max-w-[1500px] p-4 duration-200 sm:p-6">
        <Suspense fallback={<Loading />}><Outlet /></Suspense>
      </main>
      <CommandPalette open={palette} onOpenChange={setPalette} />
    </div>
  )
}
