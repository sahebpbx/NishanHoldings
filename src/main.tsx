import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Toaster } from 'sonner'
import App from './App'
import { ConfirmProvider } from './components/app/confirm'
import { TooltipProvider } from './components/ui/tooltip'
import { AuthProvider } from './features/auth/AuthProvider'
import './index.css'
import { brand } from './config/brand'
import { initBackend } from './lib/backend'

document.title = brand.name
const root = createRoot(document.getElementById('root')!)
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1 } } })

initBackend()
  .then(() => {
    root.render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <TooltipProvider>
              <ConfirmProvider>
                <AuthProvider>
                  <App />
                </AuthProvider>
                <Toaster position="bottom-right" richColors closeButton />
              </ConfirmProvider>
            </TooltipProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </StrictMode>,
    )
  })
  .catch((error: Error) => root.render(<p style={{ padding: 24 }}>The app could not start: {error.message}</p>))
