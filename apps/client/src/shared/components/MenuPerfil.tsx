import { LogOut, Monitor, Moon, Sun, UserRound } from 'lucide-react'
import { normalizarModo, useModoTema } from '../lib/modoTema'
import { PESTANAS_PERFIL } from '../lib/pestanasPerfil'
import { cerrarSesion, obtenerUsuarioSesion, RUTA_PERFIL } from '../lib/sesion'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/base/dropdown-menu'

function inicialesEmpresa(razonSocial: string) {
  return (
    razonSocial
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((parte) => parte[0])
      .join('')
      .toUpperCase() || 'E'
  )
}

const TEMAS = [
  { valor: 'light', etiqueta: 'Claro', icono: Sun },
  { valor: 'dark', etiqueta: 'Oscuro', icono: Moon },
  { valor: 'system', etiqueta: 'Sistema', icono: Monitor },
] as const

/**
 * v2: avatar circular que abre el menú de la cuenta: quién es, a qué empresa pertenece
 * (con su rol), las pestañas del perfil (HU-13), el tema de apariencia y «Cerrar sesión».
 */
export function MenuPerfil({ usuario, rol }: { usuario?: string; rol?: string }) {
  const sesion = obtenerUsuarioSesion()
  const { modo, cambiarModo } = useModoTema()
  const empresa = sesion?.empresa
  const iniciales = usuario ? usuario.slice(0, 2).toUpperCase() : null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={usuario ? `Menú de perfil de ${usuario}` : 'Menú de perfil'}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {iniciales ?? <UserRound aria-hidden className="size-4" />}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-[300px] overflow-hidden rounded-ds-card p-0"
        aria-label="Mi cuenta"
      >
        <div className="flex items-center gap-3 p-4">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground"
          >
            {iniciales ?? <UserRound className="size-4" />}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-ds-text">
              {usuario || 'Mi perfil'}
            </span>
            {sesion?.email && (
              <span className="block truncate text-[12px] text-ds-text-secondary">
                {sesion.email}
              </span>
            )}
          </span>
        </div>
        <div className="mx-2.5 flex items-center gap-3 rounded-ds-control bg-ds-secondary p-3">
          {empresa?.logoUrl ? (
            <img
              src={empresa.logoUrl}
              alt=""
              className="size-10 shrink-0 rounded-full bg-ds-surface object-contain"
            />
          ) : (
            <span
              aria-hidden
              className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-bold text-primary-foreground"
            >
              {empresa ? inicialesEmpresa(empresa.razonSocial) : 'AP'}
            </span>
          )}
          <span className="min-w-0">
            <span className="block text-[11px] text-ds-text-secondary">
              {empresa ? 'Empresa' : 'Plataforma'}
            </span>
            <span className="block truncate text-[14px] font-semibold text-ds-text">
              {empresa?.razonSocial ?? 'Apollo'}
            </span>
            {rol && (
              <span className="block truncate text-[12px] text-ds-text-secondary">{rol}</span>
            )}
          </span>
        </div>
        <div className="p-2">
          {PESTANAS_PERFIL.map(({ id, etiqueta, icono: Icono }) => (
            <DropdownMenuItem key={id} asChild className="cursor-pointer rounded-ds-control py-2.5">
              <a href={`${RUTA_PERFIL}#${id}`}>
                <Icono aria-hidden />
                {etiqueta}
              </a>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="px-3 text-[12px] font-medium text-ds-text-secondary">
            Apariencia
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={modo}
            onValueChange={(valor) => cambiarModo(normalizarModo(valor))}
          >
            {TEMAS.map(({ valor, etiqueta, icono: Icono }) => (
              <DropdownMenuRadioItem
                key={valor}
                value={valor}
                className="rounded-ds-control py-2.5"
              >
                <Icono aria-hidden className="size-4" />
                {etiqueta}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            className="cursor-pointer rounded-ds-control py-2.5"
            onSelect={() => cerrarSesion()}
          >
            <LogOut aria-hidden />
            Cerrar sesión
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
