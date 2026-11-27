import type { ReactNode } from 'react';
import { Toaster } from '../../shared/components/ui/sonner';
import { TooltipProvider } from '../../shared/components/ui/base/tooltip';

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <TooltipProvider delayDuration={300}>
      {children}
      {/* Posicionado abajo a la derecha, ideal para PWA móviles e interfaces de escritorio */}
      <Toaster position="bottom-right" richColors closeButton duration={4000} />
    </TooltipProvider>
  );
}
