import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LogOut, Menu, X } from 'lucide-react'
import { enlaceActivo, NAVEGACION, type Rol } from '../../lib/espacios'
import { cerrarSesion, NOMBRE_ROL, obtenerUsuarioSesion } from '../../lib/sesion'
import { cn } from '../../lib/cn'
import { LogoCompleto, LogoIcono } from '../Logo'
import { EmpresaActual } from '../EmpresaActual'
import { CampanaNotificaciones } from '../CampanaNotificaciones'
import { MenuPerfil } from '../MenuPerfil'
import { SelectorTema } from '../SelectorTema'
import { IconButton } from '../ui/Button'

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
    <nav aria-label="Navegación principal" className={compacta ? 'px-2' : 'px-4'}>
      {NAVEGACION[rol].map(({ seccion, items }) => (
        <div key={seccion} className="mb-7">
          <p
            className={cn(
              'mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.1em] text-ds-text-secondary',
              compacta && 'sr-only',
            )}
          >
            {seccion}
          </p>
          <ul className="flex flex-col gap-1.5">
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
                      'flex h-10 items-center gap-3 rounded-full text-[13px] font-medium transition-colors [&_svg]:size-[18px]',
                      compacta ? 'justify-center' : 'px-3',
                      activo
                        ? 'bg-ds-accent-subtle font-semibold text-ds-accent ring-1 ring-inset ring-ds-accent/25'
                        : 'text-ds-text hover:bg-ds-secondary',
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

function BotonSalir({ compacto = false }: { compacto?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => cerrarSesion()}
      title={compacto ? 'Cerrar sesión' : undefined}
      className={cn(
        'flex h-10 w-full items-center gap-3 rounded-full text-[13px] text-ds-text-secondary hover:bg-ds-secondary hover:text-ds-text [&_svg]:size-[18px]',
        compacto ? 'justify-center' : 'px-3',
      )}
    >
      <LogOut aria-hidden />
      <span className={cn(compacto && 'sr-only')}>Cerrar sesión</span>
    </button>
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
  const botonMenu = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  function cerrarMenu() {
    setDrawer(false)
    requestAnimationFrame(() => botonMenu.current?.focus())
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

  return (
    <div className="ds-app min-h-screen w-full font-sans md:p-3 lg:p-5">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-xl focus:bg-popover focus:px-3 focus:py-2 focus:text-popover-foreground"
      >
        Saltar al contenido
      </a>
      <div className="apollo-shell relative flex min-h-screen overflow-clip text-ds-text md:min-h-[calc(100vh-24px)] md:rounded-[26px] lg:min-h-[calc(100vh-40px)] lg:rounded-[30px]">
        <aside className="apollo-sidebar sticky top-0 z-30 hidden h-screen w-16 shrink-0 flex-col md:top-6 md:my-3 md:ml-3 md:mr-2 md:flex md:h-[calc(100vh-48px)] md:rounded-[20px] lg:top-8 lg:h-[calc(100vh-64px)] lg:w-52 lg:rounded-[24px]">
          <div className="flex h-24 items-center justify-center px-2 lg:px-4">
            <span className="grid place-items-center mix-blend-multiply lg:hidden dark:overflow-hidden dark:rounded-md dark:mix-blend-normal">
              <LogoIcono ancho={34} />
            </span>
            <span className="hidden w-full items-center justify-center lg:flex">
              <LogoCompleto className="h-[76px] mix-blend-multiply dark:mix-blend-normal" />
            </span>
          </div>
          <div className="flex-1 overflow-y-auto pt-3">
            <div className="lg:hidden">
              <Navegacion rol={rol} actual={actual} compacta />
            </div>
            <div className="hidden lg:block">
              <Navegacion rol={rol} actual={actual} />
            </div>
          </div>
          <div className="border-t border-ds-border p-2 lg:p-4">
            <div className="lg:hidden">
              <BotonSalir compacto />
            </div>
            <div className="hidden lg:block">
              <BotonSalir />
            </div>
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
              className="apollo-sidebar absolute inset-y-0 left-0 flex w-64 max-w-[85vw] flex-col rounded-r-[24px] shadow-ds-modal"
            >
              <div className="flex h-20 items-center justify-between pl-4 pr-3">
                <span>
                  <LogoCompleto className="h-14 mix-blend-multiply dark:mix-blend-normal" />
                </span>
                <IconButton
                  etiqueta="Cerrar menú"
                  tamano="sm"
                  className="text-ds-text-secondary hover:bg-ds-secondary hover:text-ds-text"
                  onClick={cerrarMenu}
                >
                  <X aria-hidden />
                </IconButton>
              </div>
              <div className="flex-1 overflow-y-auto pt-5">
                <Navegacion rol={rol} actual={actual} onNavegar={() => setDrawer(false)} />
              </div>
              <div className="border-t border-ds-border p-4">
                <BotonSalir />
              </div>
            </div>
          </div>
        )}
        <div inert={drawer} className="min-w-0 flex-1">
          <header className="apollo-topbar sticky top-0 z-20 flex min-h-16 items-center gap-2 px-3 py-3 sm:min-h-20 sm:gap-3 sm:px-7 lg:px-9">
            <IconButton
              ref={botonMenu}
              etiqueta="Abrir menú"
              className="shrink-0 md:hidden"
              aria-expanded={drawer}
              onClick={() => setDrawer(true)}
            >
              <Menu aria-hidden />
            </IconButton>
            <div className="min-w-0">
              <EmpresaActual empresa={sesion?.empresa} />
            </div>
            <div className="min-w-0 flex-1 text-sm font-semibold text-ds-text">
              <span className="sr-only">{modulo}</span>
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
            className="px-4 pb-8 pt-4 focus:outline-none sm:px-7 lg:px-9 lg:pb-10 lg:pt-5"
          >
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5">{children}</div>
          </main>
        </div>
      </div>
    </div>
  )
}
