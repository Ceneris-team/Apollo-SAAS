import type { ReactNode } from 'react';
import { Toaster } from '../../shared/components/ui/sonner';

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <>
      {children}
      {/* Posicionado abajo a la derecha, ideal para PWA móviles e interfaces de escritorio */}
      <Toaster position="bottom-right" richColors closeButton duration={4000} />
    </>
  );
}
