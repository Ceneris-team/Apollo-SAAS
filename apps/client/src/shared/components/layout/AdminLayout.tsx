import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Building2, House, Layers, LogOut, MapPin, Menu, Users, X } from 'lucide-react'
import { cerrarSesion, obtenerUsuarioSesion } from '../../lib/sesion'
import { cn } from '../../lib/cn'
import { LogoCompleto, LogoIcono } from '../Logo'
import { EmpresaActual } from '../EmpresaActual'
import { IconButton } from '../ui/Button'

type Rol = 'SUPERADMIN' | 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR'
interface ItemNav {
  etiqueta: string
  href: string
  icono: ReactNode
}

const NAVEGACION: Record<Rol, { seccion: string; items: ItemNav[] }[]> = {
  SUPERVISOR: [
    {
      seccion: 'Formación',
      items: [
        { etiqueta: 'Inicio', href: '/', icono: <House aria-hidden /> },
        {
          etiqueta: 'Capacitaciones',
          href: '/supervisor/capacitaciones',
          icono: <BookOpen aria-hidden />,
        },
      ],
    },
  ],
  ADMINISTRADOR_EMPRESA: [
    {
      seccion: 'Formación',
      items: [
        { etiqueta: 'Inicio', href: '/', icono: <House aria-hidden /> },
        {
          etiqueta: 'Capacitaciones',
          href: '/admin/capacitaciones',
          icono: <BookOpen aria-hidden />,
        },
      ],
    },
    {
      seccion: 'Organización',
      items: [
        { etiqueta: 'Usuarios', href: '/admin/usuarios', icono: <Users aria-hidden /> },
        { etiqueta: 'Sedes', href: '/admin/sedes', icono: <MapPin aria-hidden /> },
        {
          etiqueta: 'Áreas y puestos',
          href: '/admin/areas-puestos',
          icono: <Layers aria-hidden />,
        },
      ],
    },
  ],
  SUPERADMIN: [
    {
      seccion: 'Plataforma',
      items: [
        { etiqueta: 'Empresas', href: '/superadmin/empresas', icono: <Building2 aria-hidden /> },
      ],
    },
  ],
}

const NOMBRE_ROL: Record<string, string> = {
  SUPERADMIN: 'Superadministrador',
  ADMINISTRADOR_EMPRESA: 'Administrador de empresa',
  SUPERVISOR: 'Supervisor',
  TRABAJADOR: 'Trabajador',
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
    <nav aria-label="Navegación principal" className={compacta ? 'px-2' : 'px-4'}>
      {NAVEGACION[rol].map(({ seccion, items }) => (
        <div key={seccion} className="mb-7">
          <p
            className={cn(
              'mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.1em] text-[#798c98]',
              compacta && 'sr-only',
            )}
          >
            {seccion}
          </p>
          <ul className="flex flex-col gap-1.5">
            {items.map((item) => {
              const activo =
                actual === item.href || (item.href !== '/' && actual.startsWith(item.href + '/'))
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
                        ? 'bg-[#8bbbd5] font-semibold text-[#122f42] shadow-[0_5px_14px_rgba(77,146,181,.16)]'
                        : 'text-[#394c58] hover:bg-[#edf7fb]',
                    )}
                  >
                    {item.icono}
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
        'flex h-10 w-full items-center gap-3 rounded-full text-[13px] text-[#526071] hover:bg-[#edf7fb] hover:text-[#0b0a0a] [&_svg]:size-[18px]',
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
}: {
  rol: Rol
  modulo: string
  children: ReactNode
}) {
  const sesion = obtenerUsuarioSesion()
  const actual = window.location.pathname.replace(/\/+$/, '') || '/'
  const [drawer, setDrawer] = useState(false)
  const botonMenu = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!drawer) return
    panel.current?.querySelector<HTMLElement>('a, button')?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawer(false)
        botonMenu.current?.focus()
      }
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [drawer])

  const nombre = sesion?.username ?? ''
  const rolSesion = sesion?.role ? (NOMBRE_ROL[sesion.role] ?? sesion.role) : NOMBRE_ROL[rol]

  return (
    <div className="ds-app min-h-screen w-full font-sans md:p-3 lg:p-5">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-xl focus:bg-white focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>
      <div className="apollo-shell relative flex min-h-screen overflow-clip bg-white md:min-h-[calc(100vh-24px)] md:rounded-[26px] lg:min-h-[calc(100vh-40px)] lg:rounded-[30px]">
        <aside className="apollo-sidebar sticky top-0 z-30 hidden h-screen w-16 shrink-0 flex-col md:top-6 md:my-3 md:ml-3 md:mr-2 md:flex md:h-[calc(100vh-48px)] md:rounded-[20px] lg:top-8 lg:h-[calc(100vh-64px)] lg:w-52 lg:rounded-[24px]">
          <div className="flex h-24 items-center justify-center px-2 lg:px-4">
            <span className="mix-blend-multiply lg:hidden">
              <LogoIcono ancho={34} />
            </span>
            <span className="hidden w-full items-center justify-center lg:flex">
              <LogoCompleto className="h-[76px] mix-blend-multiply" />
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
          <div className="border-t border-[#edf2f5] p-2 lg:p-4">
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
              onClick={() => setDrawer(false)}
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
                <LogoCompleto className="h-14 mix-blend-multiply" />
                </span>
                <IconButton
                  etiqueta="Cerrar menú"
                  tamano="sm"
                  className="text-[#173e5c] hover:bg-[#e4f3f9]"
                  onClick={() => {
                    setDrawer(false)
                    botonMenu.current?.focus()
                  }}
                >
                  <X aria-hidden />
                </IconButton>
              </div>
              <div className="flex-1 overflow-y-auto pt-5">
                <Navegacion rol={rol} actual={actual} onNavegar={() => setDrawer(false)} />
              </div>
              <div className="border-t border-[#edf2f5] p-4">
                <BotonSalir />
              </div>
            </div>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <header className="apollo-topbar sticky top-0 z-20 flex min-h-20 items-center gap-3 px-5 py-3 sm:px-7 lg:px-9">
            <IconButton
              ref={botonMenu}
              etiqueta="Abrir menú"
              className="-ml-2 md:hidden"
              aria-expanded={drawer}
              onClick={() => setDrawer(true)}
            >
              <Menu aria-hidden />
            </IconButton>
            <EmpresaActual empresa={sesion?.empresa} />
            <div className="min-w-0 flex-1 text-sm font-semibold text-ds-text">
              <span className="sr-only">{modulo}</span>
            </div>
            <div className="flex min-w-0 items-center gap-3 border-l border-[#e7eef2] pl-3 sm:pl-4">
              <span
                aria-hidden
                className="flex size-[36px] shrink-0 items-center justify-center rounded-full bg-ds-accent-subtle text-[12px] font-semibold text-ds-accent"
              >
                {(nombre.slice(0, 2) || 'AP').toUpperCase()}
              </span>
              <div className="hidden min-w-0 flex-col leading-tight sm:flex">
                <span className="truncate text-[13px] font-semibold text-ds-text" title={nombre}>
                  {nombre || 'Sesión activa'}
                </span>
                <span className="truncate text-[12px] text-ds-text-secondary">{rolSesion}</span>
              </div>
            </div>
          </header>
          <main
            id="contenido"
            tabIndex={-1}
            className="px-5 pb-8 pt-4 focus:outline-none sm:px-7 lg:px-9 lg:pb-10 lg:pt-5"
          >
            <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5">{children}</div>
          </main>
        </div>
      </div>
    </div>
  )
}
