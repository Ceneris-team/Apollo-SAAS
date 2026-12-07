import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { enlaceActivo, NAVEGACION } from '../../lib/espacios'
import { NOMBRE_ROL, obtenerUsuarioSesion } from '../../lib/sesion'
import { LogoIcono } from '../Logo'
import { EmpresaActual } from '../EmpresaActual'
import { CampanaNotificaciones } from '../CampanaNotificaciones'
import { MenuPerfil } from '../MenuPerfil'
import { SelectorTema } from '../SelectorTema'

/**
 * HU-44: layout del trabajador. Pensado primero para el celular: una columna de contenido
 * que en PC se ensancha. v2: cabecera sobre el lienzo con la navegación en pastillas, la
 * empresa de la cuenta y los mismos controles de tema y perfil que el resto de la app (HU-13).
 * `ancho`: más espacio para la vista del curso por módulos (índice lateral + contenido).
 */
export function TrabajadorLayout({
  children,
  ancho = false,
}: {
  children: ReactNode
  ancho?: boolean
}) {
  const sesion = obtenerUsuarioSesion()
  const ruta = window.location.pathname.replace(/\/+$/, '')
  const contenedor = cn(
    'mx-auto w-full px-4 lg:px-8',
    ancho ? 'max-w-7xl' : 'max-w-3xl lg:max-w-5xl',
  )
  const enlaces = NAVEGACION.TRABAJADOR[0].items
  // La vista del curso cuelga de «Mis capacitaciones».
  const activo = (item: (typeof enlaces)[number]) => enlaceActivo(ruta, item)

  const navegacion = (clase: string) => (
    <nav aria-label="Mi formación" className={clase}>
      {enlaces.map((item) => (
        <a
          key={item.href}
          href={item.href}
          aria-current={activo(item) ? 'page' : undefined}
          className={cn(
            'flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition-colors',
            activo(item)
              ? 'bg-ds-accent-subtle font-semibold text-ds-accent'
              : 'text-ds-text-secondary hover:bg-ds-secondary hover:text-ds-text',
          )}
        >
          <item.Icono aria-hidden className="hidden size-4 shrink-0 sm:block lg:hidden" />
          {item.etiqueta}
        </a>
      ))}
    </nav>
  )

  return (
    <div className="ds-app min-h-screen w-full font-sans text-[15px] text-ds-text">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-ds-control focus:bg-popover focus:px-3 focus:py-2 focus:text-popover-foreground"
      >
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-20 bg-ds-bg/95 py-3">
        <div className={cn(contenedor, 'flex items-center gap-2 sm:gap-3')}>
          <a href="/trabajador" aria-label="Apollo, inicio" className="shrink-0">
            <LogoIcono ancho={38} />
          </a>
          {navegacion('ml-2 hidden gap-1 rounded-full bg-ds-surface p-1 lg:flex')}
          <span className="flex-1" />
          <div className="min-w-0">
            <EmpresaActual empresa={sesion?.empresa} />
          </div>
          {/* HU-16: avisos de cambio de puesto. DEF-23: controles de 44 × 44 px. */}
          <CampanaNotificaciones tactil />
          <SelectorTema tactil />
          <MenuPerfil
            usuario={sesion?.username}
            rol={sesion?.role ? (NOMBRE_ROL[sesion.role] ?? sesion.role) : undefined}
          />
        </div>
        <div className={cn(contenedor, 'mt-2 lg:hidden')}>
          {navegacion(
            'flex gap-1 overflow-x-auto rounded-full bg-ds-surface p-1 [scrollbar-width:none]',
          )}
        </div>
      </header>
      <main
        id="contenido"
        tabIndex={-1}
        className={cn(contenedor, 'py-5 focus:outline-none sm:py-6')}
      >
        {children}
      </main>
    </div>
  )
}
