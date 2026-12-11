import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from '../../shared/components/ui/sonner'
import { TooltipProvider } from '../../shared/components/ui/base/tooltip'
import { ModoTemaProvider } from './ModoTemaProvider'

interface AppProvidersProps {
  children: ReactNode
}

const consultas = new QueryClient()

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <QueryClientProvider client={consultas}>
      <ModoTemaProvider>
        <TooltipProvider delayDuration={300}>
          {children}
          <Toaster position="bottom-right" richColors closeButton duration={4000} />
        </TooltipProvider>
      </ModoTemaProvider>
    </QueryClientProvider>
  )
}
