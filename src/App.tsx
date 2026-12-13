import { lazy, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { AppShell } from './components/app/AppShell'
import { EmptyState, Loading } from './components/app/page'
import { Button } from './components/ui/button'
import { useAuth } from './features/auth/AuthProvider'
import { ForgotPasswordPage, LoginPage, ResetPasswordPage } from './features/auth/pages'

const Dashboard = lazy(() => import('./features/dashboard/Dashboard'))
const Dispatch = lazy(() => import('./features/dispatch/Dispatch'))
const LoadDetail = lazy(() => import('./features/loads/LoadDetail'))
const NewLoad = lazy(() => import('./features/slips/NewLoad'))
const Fleet = lazy(() => import('./features/records/Fleet'))
const Drivers = lazy(() => import('./features/records/Drivers').then((m) => ({ default: m.DriversPage })))
const DriverDetail = lazy(() => import('./features/records/Drivers').then((m) => ({ default: m.DriverPage })))
const EquipmentDetail = lazy(() => import('./features/records/EquipmentDetail'))
const Clients = lazy(() => import('./features/records/Clients').then((m) => ({ default: m.ClientsPage })))
const ClientDetail = lazy(() => import('./features/records/Clients').then((m) => ({ default: m.ClientPage })))
const Vendors = lazy(() => import('./features/records/Vendors').then((m) => ({ default: m.VendorsPage })))
const VendorDetail = lazy(() => import('./features/records/Vendors').then((m) => ({ default: m.VendorPage })))
const Invoicing = lazy(() => import('./features/invoicing/Invoicing'))
const InvoiceDetail = lazy(() => import('./features/invoicing/InvoiceDetail'))
const DriverPay = lazy(() => import('./features/pay/DriverPay'))
const Reports = lazy(() => import('./features/reports/Reports'))
const Settings = lazy(() => import('./features/settings/Settings'))

function Protected({ children }: { children: ReactNode }) {
  const { loading, profile, signOut } = useAuth()
  const { pathname } = useLocation()
  if (loading) return <div className="mx-auto max-w-md p-10"><p className="text-muted-foreground mb-4 text-sm">Starting up…</p><Loading rows={4} /></div>
  if (!profile) return <Navigate to="/login" replace state={{ from: pathname }} />
  if (profile.role === 'driver')
    return <EmptyState title="Driver access is coming with the mobile app" hint="Ask an administrator if you need office access." action={<Button onClick={() => void signOut()}>Sign out</Button>} />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<Protected><AppShell /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="dispatch" element={<Dispatch />} />
        <Route path="loads/new" element={<NewLoad />} />
        <Route path="loads/:id" element={<LoadDetail />} />
        <Route path="fleet" element={<Fleet />} />
        <Route path="fleet/:kind/:id" element={<EquipmentDetail />} />
        <Route path="drivers" element={<Drivers />} />
        <Route path="drivers/:id" element={<DriverDetail />} />
        <Route path="clients" element={<Clients />} />
        <Route path="clients/:id" element={<ClientDetail />} />
        <Route path="vendors" element={<Vendors />} />
        <Route path="vendors/:id" element={<VendorDetail />} />
        <Route path="invoicing" element={<Invoicing />} />
        <Route path="invoicing/:id" element={<InvoiceDetail />} />
        <Route path="pay" element={<DriverPay />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<EmptyState title="Page not found" />} />
      </Route>
    </Routes>
  )
}
