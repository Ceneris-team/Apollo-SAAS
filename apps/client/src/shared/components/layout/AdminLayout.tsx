import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Building2,
  ChevronRight,
  CloudUpload,
  House,
  Layers,
  LogOut,
  MapPin,
  Menu,
  Users,
  X,
} from 'lucide-react'
import { cerrarSesion, NOMBRE_ROL, obtenerUsuarioSesion } from '../../lib/sesion'
import { cn } from '../../lib/cn'
import { LogoIcono, LogoMarca } from '../Logo'
import { CampanaNotificaciones } from '../CampanaNotificaciones'
import { MenuPerfil } from '../MenuPerfil'
import { SelectorTema } from '../SelectorTema'
import { IconButton } from '../ui/Button'

type Rol = 'SUPERADMIN' | 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR' | 'TRABAJADOR'

interface ItemNav {
  etiqueta: string
  href: string
  icono: ReactNode
}

/** Navegación por rol: solo módulos con ruta y permisos reales. */
const NAVEGACION: Record<Rol, { seccion: string; items: ItemNav[] }[]> = {
  TRABAJADOR: [
    {
      seccion: 'Apollo',
      items: [
        { etiqueta: 'Inicio', href: '/trabajador', icono: <House aria-hidden /> },
        {
          etiqueta: 'Mis capacitaciones',
          href: '/trabajador/capacitaciones',
          icono: <BookOpen aria-hidden />,
        },
      ],
    },
  ],
  SUPERVISOR: [
    {
      seccion: 'Formación',
      items: [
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
        {
          etiqueta: 'Archivos',
          href: '/admin/archivos',
          icono: <CloudUpload aria-hidden />,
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
    <nav
      aria-label="Navegación principal"
      className={cn('flex flex-col gap-6', compacta ? 'px-2' : 'px-4')}
    >
      {NAVEGACION[rol].map(({ seccion, items }) => (
        <div key={seccion}>
          <p
            className={cn('mb-2 px-2.5 text-[12px] text-ds-text-secondary', compacta && 'sr-only')}
          >
            {seccion}
          </p>
          <ul className="flex flex-col gap-1">
            {items.map((item) => {
              const activo = actual === item.href
              return (
                <li key={item.href}>
                  <a
                    href={item.href}
                    onClick={onNavegar}
                    aria-current={activo ? 'page' : undefined}
                    title={compacta ? item.etiqueta : undefined}
                    className={cn(
                      'flex h-10 items-center gap-3 rounded-ds-control text-[14px] transition-colors duration-150 [&_svg]:size-[19px]',
                      compacta ? 'justify-center' : 'px-2.5',
                      activo
                        ? 'bg-ds-accent-subtle font-medium text-ds-accent'
                        : 'text-ds-text hover:bg-ds-input',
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
        'flex h-10 w-full items-center gap-3 rounded-ds-control text-[14px] text-ds-text-secondary transition-colors duration-150',
        'hover:bg-ds-input hover:text-ds-text [&_svg]:size-[19px]',
        compacto ? 'justify-center' : 'px-2.5',
      )}
    >
      <LogOut aria-hidden />
      <span className={cn(compacto && 'sr-only')}>Cerrar sesión</span>
    </button>
  )
}

/**
 * Layout administrativo compartido por roles (§4): sidebar blanco de 240 px en
 * desktop, compacto de 64 px en tablet y drawer en móvil; header de 64 px con
 * breadcrumb y el usuario y rol reales de la sesión.
 */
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

  const nombre = usuario ?? sesion?.username ?? ''
  const rolSesion =
    !usuario && sesion?.role ? (NOMBRE_ROL[sesion.role] ?? sesion.role) : NOMBRE_ROL[rol]

  return (
    <div className="ds-app min-h-screen w-full font-sans">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-ds-control focus:bg-ds-surface focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>

      {/* Sidebar: compacto en tablet, completo en desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-16 flex-col border-r border-ds-border bg-ds-surface md:flex lg:w-60">
        <div className="flex h-16 items-center justify-center px-5 lg:justify-start">
          <span className="lg:hidden">
            <LogoIcono ancho={34} />
          </span>
          <span className="hidden lg:block">
            <LogoMarca />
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
        <div className="border-t border-ds-border p-2 lg:p-4">
          <span className="lg:hidden">
            <BotonSalir compacto />
          </span>
          <span className="hidden lg:block">
            <BotonSalir />
          </span>
        </div>
      </aside>

      {/* Drawer móvil */}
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
            className="absolute inset-y-0 left-0 flex w-60 max-w-[85vw] flex-col bg-ds-surface shadow-ds-modal"
          >
            <div className="flex h-16 items-center justify-between pl-5 pr-3">
              <LogoMarca />
              <IconButton
                etiqueta="Cerrar menú"
                tamano="sm"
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
            <div className="border-t border-ds-border p-4">
              <BotonSalir />
            </div>
          </div>
        </div>
      )}

      <div className="md:pl-16 lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ds-border bg-ds-surface px-4 sm:px-6 lg:px-8">
          <IconButton
            ref={botonMenu}
            etiqueta="Abrir menú"
            className="-ml-2 md:hidden"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Menu aria-hidden />
          </IconButton>
          <nav aria-label="Ruta de navegación" className="min-w-0 flex-1">
            <ol className="flex items-center gap-1.5 text-[13px]">
              <li className="hidden text-ds-text-secondary sm:block">
                {rol === 'TRABAJADOR' ? 'Mi espacio' : 'Administración'}
              </li>
              <li aria-hidden className="hidden text-ds-text-secondary sm:block">
                <ChevronRight className="size-3.5" />
              </li>
              <li aria-current="page" className="truncate font-medium text-ds-text">
                {modulo}
              </li>
            </ol>
          </nav>
          {/* HT-08: empresa del usuario, fija (sin selector). El superadmin no tiene. */}
          {sesion?.empresa && (
            <div className="hidden min-w-0 items-center gap-2.5 border-r border-ds-border pr-4 md:flex">
              {sesion.empresa.logoUrl && (
                <img
                  src={sesion.empresa.logoUrl}
                  alt=""
                  className="size-7 shrink-0 rounded-ds-control object-contain"
                />
              )}
              <span
                className="max-w-[220px] truncate text-[13px] font-medium text-ds-text"
                title={sesion.empresa.razonSocial}
              >
                {sesion.empresa.razonSocial}
              </span>
            </div>
          )}
          {/* HU-03: avisos de límites del plan para administradores y supervisores. */}
          {(sesion?.role === 'ADMINISTRADOR_EMPRESA' || sesion?.role === 'SUPERVISOR') && (
            <CampanaNotificaciones />
          )}
          <SelectorTema />
          <MenuPerfil usuario={nombre} rol={rolSesion} />
        </header>
        <main
          id="contenido"
          tabIndex={-1}
          className="px-4 py-6 focus:outline-none sm:px-6 lg:px-8 lg:py-7"
        >
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  )
}
