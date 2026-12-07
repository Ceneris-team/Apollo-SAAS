import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { enlaceActivo, NAVEGACION, type Rol } from '../../lib/espacios'
import { NOMBRE_ROL, obtenerUsuarioSesion } from '../../lib/sesion'
import { cn } from '../../lib/cn'
import { LogoCompleto, LogoIcono } from '../Logo'
import { EmpresaActual } from '../EmpresaActual'
import { CampanaNotificaciones } from '../CampanaNotificaciones'
import { MenuPerfil } from '../MenuPerfil'
import { SelectorTema } from '../SelectorTema'
import { IconButton } from '../ui/Button'

/** v2: la barra lateral se puede plegar a un riel de iconos; la preferencia se recuerda. */
const CLAVE_PLEGADA = 'apollo-barra-plegada'

function leerPlegada() {
  try {
    return window.localStorage.getItem(CLAVE_PLEGADA) === '1'
  } catch {
    return false
  }
}

function Navegacion({
  rol,
  actual,
  compacta = false,
  onNavegar,
}: {
  rol: Rol
  actual: string
  compacta?: boolean
  onNavegar?: () => void
}) {
  return (
    <nav aria-label="Navegación principal" className={compacta ? 'px-3' : 'px-4'}>
      {NAVEGACION[rol].map(({ seccion, items }) => (
        <div key={seccion} className="mb-6">
          <p
            className={cn(
              'mb-2 px-3 text-[12px] font-semibold uppercase tracking-[.04em] text-ds-text-secondary',
              compacta && 'sr-only',
            )}
          >
            {seccion}
          </p>
          <ul className="flex flex-col gap-0.5">
            {items.map((item) => {
              const activo = enlaceActivo(actual, item)
              return (
                <li key={item.href}>
                  <a
                    href={item.href}
                    onClick={onNavegar}
                    aria-current={activo ? 'page' : undefined}
                    title={compacta ? item.etiqueta : undefined}
                    className={cn(
                      'flex h-11 items-center gap-3 rounded-ds-control text-[15px] transition-colors [&_svg]:size-[18px]',
                      compacta ? 'justify-center' : 'px-3',
                      activo
                        ? 'bg-ds-accent-subtle font-semibold text-ds-accent'
                        : 'font-medium text-ds-text-secondary hover:bg-ds-secondary hover:text-ds-text',
                    )}
                  >
                    <item.Icono aria-hidden />
                    <span className={cn(compacta && 'sr-only')}>{item.etiqueta}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

/** Tarjeta de la cuenta al pie de la barra: avatar, nombre y empresa a la que pertenece. */
function Cuenta({
  nombre,
  empresa,
  compacta = false,
}: {
  nombre: string
  empresa: string
  compacta?: boolean
}) {
  return (
    <div
      title={compacta ? `${nombre} · ${empresa}` : undefined}
      className={cn(
        'flex items-center gap-3 rounded-ds-control',
        compacta ? 'justify-center p-1.5' : 'bg-ds-secondary p-2.5',
      )}
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-ds-secondary-hover text-[12px] font-semibold text-ds-text-secondary"
      >
        {nombre.slice(0, 2).toUpperCase() || '?'}
      </span>
      <span className={cn('min-w-0', compacta && 'sr-only')}>
        <span className="block truncate text-[13px] font-semibold text-ds-text">{nombre}</span>
        <span className="block truncate text-[12px] text-ds-text-secondary">{empresa}</span>
      </span>
    </div>
  )
}

export function AdminLayout({
  rol,
  modulo,
  children,
  usuario,
}: {
  rol: Rol
  modulo: string
  children: ReactNode
  usuario?: string
}) {
  const sesion = obtenerUsuarioSesion()
  const actual = window.location.pathname.replace(/\/+$/, '') || '/'
  const [drawer, setDrawer] = useState(false)
  const [plegada, setPlegada] = useState(leerPlegada)
  const botonMenu = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  function cerrarMenu() {
    setDrawer(false)
    requestAnimationFrame(() => botonMenu.current?.focus())
  }

  function alternarPlegada() {
    setPlegada((valor) => {
      try {
        window.localStorage.setItem(CLAVE_PLEGADA, valor ? '0' : '1')
      } catch {
        // Sin almacenamiento (modo privado): la preferencia dura la sesión.
      }
      return !valor
    })
  }

  useEffect(() => {
    if (!drawer) return
    panel.current?.querySelector<HTMLElement>('a, button')?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cerrarMenu()
      }
      if (e.key === 'Tab') {
        const opciones = panel.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled)',
        )
        if (!opciones?.length) return
        const primero = opciones[0]
        const ultimo = opciones[opciones.length - 1]
        if (e.shiftKey && document.activeElement === primero) {
          e.preventDefault()
          ultimo.focus()
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault()
          primero.focus()
        }
      }
    }
    document.addEventListener('keydown', tecla)
    const escritorio = window.matchMedia('(min-width: 48rem)')
    const alEnsachar = () => {
      if (escritorio.matches) setDrawer(false)
    }
    escritorio.addEventListener('change', alEnsachar)
    return () => {
      document.removeEventListener('keydown', tecla)
      escritorio.removeEventListener('change', alEnsachar)
    }
  }, [drawer])

  const nombre = usuario ?? sesion?.username ?? ''
  const rolSesion =
    !usuario && sesion?.role ? (NOMBRE_ROL[sesion.role] ?? sesion.role) : NOMBRE_ROL[rol]
  const empresa = sesion?.empresa?.razonSocial ?? 'Plataforma Apollo'

  return (
    <div className="ds-app flex min-h-screen w-full font-sans text-ds-text">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-ds-control focus:bg-popover focus:px-3 focus:py-2 focus:text-popover-foreground"
      >
        Saltar al contenido
      </a>
      <aside
        className={cn(
          'apollo-sidebar sticky top-0 z-30 hidden h-screen shrink-0 flex-col py-5 transition-[width] duration-200 ease-out md:flex',
          // En tableta siempre es riel; en escritorio depende de la preferencia.
          'w-[84px]',
          !plegada && 'lg:w-[248px]',
        )}
      >
        <div
          className={cn(
            'mb-6 flex items-center gap-2 px-4',
            plegada ? 'flex-col' : 'flex-col lg:flex-row lg:justify-between',
          )}
        >
          <a href={NAVEGACION[rol][0].items[0].href} aria-label="Apollo, inicio" className="grid">
            <span className={cn('grid place-items-center', !plegada && 'lg:hidden')}>
              <LogoIcono ancho={40} />
            </span>
            {!plegada && (
              <span className="hidden lg:block">
                <LogoCompleto className="h-11" />
              </span>
            )}
          </a>
          <IconButton
            etiqueta={plegada ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            tamano="sm"
            aria-expanded={!plegada}
            onClick={alternarPlegada}
            className="hidden bg-ds-secondary hover:bg-ds-secondary-hover lg:inline-flex"
          >
            {plegada ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className={cn(!plegada && 'lg:hidden')}>
            <Navegacion rol={rol} actual={actual} compacta />
          </div>
          {!plegada && (
            <div className="hidden lg:block">
              <Navegacion rol={rol} actual={actual} />
            </div>
          )}
        </div>
        <div className="px-3 pt-3">
          <div className={cn(!plegada && 'lg:hidden')}>
            <Cuenta nombre={nombre} empresa={empresa} compacta />
          </div>
          {!plegada && (
            <div className="hidden lg:block">
              <Cuenta nombre={nombre} empresa={empresa} />
            </div>
          )}
        </div>
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="ds-overlay-anim absolute inset-0 bg-ds-overlay"
            onClick={cerrarMenu}
            aria-hidden
          />
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label="Menú de navegación"
            className="apollo-sidebar absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col rounded-r-ds-modal py-4 shadow-ds-modal"
          >
            <div className="mb-4 flex items-center justify-between pl-5 pr-3">
              <LogoCompleto className="h-11" />
              <IconButton
                etiqueta="Cerrar menú"
                tamano="sm"
                className="bg-ds-secondary hover:bg-ds-secondary-hover"
                onClick={cerrarMenu}
              >
                <X aria-hidden />
              </IconButton>
            </div>
            <div className="flex-1 overflow-y-auto">
              <Navegacion rol={rol} actual={actual} onNavegar={() => setDrawer(false)} />
            </div>
            <div className="px-3 pt-3">
              <Cuenta nombre={nombre} empresa={empresa} />
            </div>
          </div>
        </div>
      )}
      <div inert={drawer} className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex min-h-16 items-center gap-2 bg-ds-bg/95 px-4 py-3 sm:gap-3 sm:px-8 sm:py-4">
          <IconButton
            ref={botonMenu}
            etiqueta="Abrir menú"
            className="shrink-0 bg-ds-surface text-ds-text hover:bg-ds-secondary md:hidden"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Menu aria-hidden />
          </IconButton>
          <div className="min-w-0 flex-1">
            <span className="sr-only">{modulo}</span>
          </div>
          <div className="min-w-0">
            <EmpresaActual empresa={sesion?.empresa} />
          </div>
          {(sesion?.role === 'ADMINISTRADOR_EMPRESA' || sesion?.role === 'SUPERVISOR') && (
            <CampanaNotificaciones />
          )}
          <SelectorTema />
          <MenuPerfil usuario={nombre} rol={rolSesion} />
        </header>
        <main
          id="contenido"
          tabIndex={-1}
          className="px-4 pb-10 pt-2 focus:outline-none sm:px-8 lg:pt-3"
        >
          <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-5">{children}</div>
        </main>
      </div>
    </div>
  )
}
