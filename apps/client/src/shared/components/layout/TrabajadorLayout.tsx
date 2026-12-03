import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { enlaceActivo, NAVEGACION } from '../../lib/espacios'
import { NOMBRE_ROL, obtenerUsuarioSesion } from '../../lib/sesion'
import { LogoIcono } from '../Logo'
import { CampanaNotificaciones } from '../CampanaNotificaciones'
import { MenuPerfil } from '../MenuPerfil'
import { SelectorTema } from '../SelectorTema'

/**
 * HU-44: layout del trabajador. Pensado primero para el celular: cabecera de 56 px
 * con la marca de la empresa y una columna de contenido; en PC se ensancha.
 * HU-13: los mismos controles de tema y menú de perfil (con «Cerrar sesión») que el resto de la app.
 */
export function TrabajadorLayout({ children }: { children: ReactNode }) {
  const sesion = obtenerUsuarioSesion()
  const empresa = sesion?.empresa
  const ruta = window.location.pathname.replace(/\/+$/, '')
  return (
    <div className="ds-app min-h-screen w-full bg-ds-bg font-sans text-ds-text">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-ds-control focus:bg-popover focus:px-3 focus:py-2 focus:text-popover-foreground"
      >
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-20 border-b border-ds-border bg-ds-surface">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-2 px-4 lg:max-w-5xl lg:px-8">
          {empresa?.logoUrl ? (
            <img
              src={empresa.logoUrl}
              alt=""
              className="size-8 shrink-0 rounded-ds-control object-contain"
            />
          ) : (
            <LogoIcono ancho={30} />
          )}
          <span className="ml-1 min-w-0 flex-1 truncate text-[14px] font-medium text-ds-text">
            {empresa?.razonSocial ?? 'Apollo'}
          </span>
          {/* HU-16: avisos de cambio de puesto. */}
          {/* DEF-23: controles de 44 × 44 px; esta vista se usa sobre todo en el celular. */}
          <CampanaNotificaciones tactil />
          <SelectorTema tactil />
          <MenuPerfil
            usuario={sesion?.username}
            rol={sesion?.role ? (NOMBRE_ROL[sesion.role] ?? sesion.role) : undefined}
          />
        </div>
        <nav
          aria-label="Mi formación"
          className="mx-auto grid max-w-5xl grid-cols-3 gap-1 px-3 sm:flex sm:gap-5 sm:px-8"
        >
          {NAVEGACION.TRABAJADOR[0].items.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={enlaceActivo(ruta, item) ? 'page' : undefined}
              className={cn(
                'flex min-h-12 min-w-0 items-center justify-center gap-2 border-b-2 px-1 text-center text-xs font-medium sm:px-3 sm:text-sm',
                enlaceActivo(ruta, item)
                  ? 'border-ds-accent text-ds-accent'
                  : 'border-transparent text-ds-text-secondary hover:text-ds-text',
              )}
            >
              <item.Icono aria-hidden className="hidden size-4 shrink-0 sm:block" />
              {item.etiqueta}
            </a>
          ))}
        </nav>
      </header>
      <main
        id="contenido"
        tabIndex={-1}
        className="mx-auto w-full max-w-3xl px-4 py-5 focus:outline-none sm:py-8 lg:max-w-5xl lg:px-8"
      >
        {children}
      </main>
    </div>
  )
}
