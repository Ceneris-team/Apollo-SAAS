import type { ReactNode } from 'react'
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
  return (
    <div className="ds-app min-h-screen w-full bg-ds-bg font-sans">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-ds-control focus:bg-ds-surface focus:px-3 focus:py-2"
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
