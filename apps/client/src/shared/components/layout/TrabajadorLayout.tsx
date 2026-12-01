import type { ReactNode } from 'react'
import { LogOut } from 'lucide-react'
import { cerrarSesion, obtenerUsuarioSesion } from '../../lib/sesion'
import { LogoIcono } from '../Logo'

/**
 * HU-44: layout del trabajador. Pensado primero para el celular: cabecera de 56 px
 * con la marca de la empresa y una columna de contenido angosta, sin menú lateral.
 */
export function TrabajadorLayout({ children }: { children: ReactNode }) {
  const sesion = obtenerUsuarioSesion()
  const empresa = sesion?.empresa
  return (
    <div className='ds-app min-h-screen w-full bg-ds-bg font-sans'>
      <a href='#contenido' className='sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-ds-control focus:bg-ds-surface focus:px-3 focus:py-2'>
        Saltar al contenido
      </a>
      <header className='sticky top-0 z-20 border-b border-ds-border bg-ds-surface'>
        <div className='mx-auto flex h-14 w-full max-w-3xl items-center gap-3 px-4 lg:max-w-5xl lg:px-8'>
          {empresa?.logoUrl
            ? <img src={empresa.logoUrl} alt='' className='size-8 shrink-0 rounded-ds-control object-contain' />
            : <LogoIcono ancho={30} />}
          <span className='min-w-0 flex-1 truncate text-[14px] font-medium text-ds-text'>{empresa?.razonSocial ?? 'Apollo'}</span>
          <button type='button' onClick={() => cerrarSesion()}
            className='flex h-11 min-w-11 items-center justify-center gap-2 rounded-ds-control px-2.5 sm:h-9 sm:min-w-0 text-[13px] text-ds-text-secondary transition-colors hover:bg-ds-input hover:text-ds-text [&_svg]:size-[18px]'>
            <LogOut aria-hidden /><span className='hidden sm:inline'>Cerrar sesión</span><span className='sr-only sm:hidden'>Cerrar sesión</span>
          </button>
        </div>
      </header>
      <main id='contenido' tabIndex={-1} className='mx-auto w-full max-w-3xl px-4 py-5 focus:outline-none sm:py-8 lg:max-w-5xl lg:px-8'>
        {children}
      </main>
    </div>
  )
}
