import { ChevronDown, LogOut, UserRound } from 'lucide-react'
import { PESTANAS_PERFIL } from '../lib/pestanasPerfil'
import { cerrarSesion, RUTA_PERFIL } from '../lib/sesion'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/base/dropdown-menu'

export function MenuPerfil({ usuario, rol }: { usuario?: string; rol?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={usuario ? `Menú de perfil de ${usuario}` : 'Menú de perfil'}
        className="flex min-w-0 items-center gap-2 rounded-ds-control p-1.5 text-foreground hover:bg-field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=open]:bg-field"
      >
        <span
          aria-hidden
          className="grid size-[34px] shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
        >
          {usuario ? usuario.slice(0, 2).toUpperCase() : <UserRound className="size-4" />}
        </span>
        <span className="hidden min-w-0 text-left leading-tight sm:block">
          <span className="block truncate text-[13px] font-medium">{usuario || 'Mi perfil'}</span>
          {rol && <span className="block truncate text-xs text-muted-foreground">{rol}</span>}
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-52" aria-label="Mi perfil">
        <DropdownMenuLabel>Mi perfil</DropdownMenuLabel>
        {PESTANAS_PERFIL.map(({ id, etiqueta, icono: Icono }) => (
          <DropdownMenuItem key={id} asChild className="cursor-pointer">
            <a href={`${RUTA_PERFIL}#${id}`}>
              <Icono aria-hidden />
              {etiqueta}
            </a>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className="cursor-pointer"
          onSelect={() => cerrarSesion()}
        >
          <LogOut aria-hidden />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
