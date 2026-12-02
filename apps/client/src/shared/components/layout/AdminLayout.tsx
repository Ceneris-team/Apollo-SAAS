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
    <nav aria-label="Navegación principal" className={compacta ? 'px-2' : 'px-3'}>
      {NAVEGACION[rol].map(({ seccion, items }) => (
        <div key={seccion} className="mb-6">
          <p
            className={cn(
              'mb-2 px-3 text-[11px] font-semibold uppercase tracking-[.12em] text-blue-200/80',
              compacta && 'sr-only',
            )}
          >
            {seccion}
          </p>
          <ul className="flex flex-col gap-1">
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
                      'flex h-11 items-center gap-3 rounded-xl text-[14px] transition-colors [&_svg]:size-[19px]',
                      compacta ? 'justify-center' : 'px-3',
                      activo
                        ? 'bg-[#7293d7] font-semibold text-white'
                        : 'text-blue-50 hover:bg-white/10',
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
        'flex h-10 w-full items-center gap-3 rounded-xl text-[14px] text-blue-100 hover:bg-white/10 hover:text-white [&_svg]:size-[19px]',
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
  const actual = window.location.pathname.replace(/\/+$/, '')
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
    <div className="ds-app min-h-screen w-full font-sans">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-xl focus:bg-white focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>
      <aside className="apollo-sidebar fixed inset-y-0 left-0 z-30 hidden w-16 flex-col md:flex lg:w-60">
        <div className="flex h-24 items-center justify-center px-2 lg:px-4">
          <span className="rounded-xl bg-white p-2 lg:hidden">
            <LogoIcono ancho={34} />
          </span>
          <span className="hidden w-full items-center justify-center rounded-xl bg-white lg:flex">
            <LogoCompleto className="h-[76px]" />
          </span>
        </div>
        <div className="flex-1 overflow-y-auto pt-5">
          <div className="lg:hidden">
            <Navegacion rol={rol} actual={actual} compacta />
          </div>
          <div className="hidden lg:block">
            <Navegacion rol={rol} actual={actual} />
          </div>
        </div>
        <div className="border-t border-white/15 p-2 lg:p-4">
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
            className="apollo-sidebar absolute inset-y-0 left-0 flex w-64 max-w-[85vw] flex-col shadow-ds-modal"
          >
            <div className="flex h-20 items-center justify-between pl-4 pr-3">
              <span className="rounded-xl bg-white px-2">
                <LogoCompleto className="h-14" />
              </span>
              <IconButton
                etiqueta="Cerrar menú"
                tamano="sm"
                className="text-white hover:bg-white/10 hover:text-white"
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
            <div className="border-t border-white/15 p-4">
              <BotonSalir />
            </div>
          </div>
        </div>
      )}
      <div className="md:pl-16 lg:pl-60">
        <header className="apollo-topbar sticky top-0 z-20 flex min-h-18 items-center gap-3 px-4 py-2 sm:px-6 lg:px-8">
          <IconButton
            ref={botonMenu}
            etiqueta="Abrir menú"
            className="-ml-2 md:hidden"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Menu aria-hidden />
          </IconButton>
          <div className="min-w-0 flex-1 text-sm font-semibold text-ds-text">
            <span className="md:sr-only">{modulo}</span>
          </div>
          <EmpresaActual empresa={sesion?.empresa} />
          <div className="flex min-w-0 items-center gap-3 border-l border-ds-border pl-3 sm:pl-4">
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
          className="px-4 py-7 focus:outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  )
}
