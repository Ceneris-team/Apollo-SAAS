import { Monitor, Moon, Sun } from 'lucide-react'
import { normalizarModo, useModoTema, type ModoTema } from '../lib/modoTema'
import { IconButton } from './ui/Button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from './ui/base/dropdown-menu'

const OPCIONES = {
  light: { etiqueta: 'Claro', icono: Sun },
  dark: { etiqueta: 'Oscuro', icono: Moon },
  system: { etiqueta: 'Sistema', icono: Monitor },
} satisfies Record<ModoTema, { etiqueta: string; icono: typeof Sun }>

export function SelectorTema() {
  const { modo, cambiarModo } = useModoTema()
  const { etiqueta, icono: Icono } = OPCIONES[modo]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton etiqueta={`Cambiar tema (actual: ${etiqueta})`} tamano="sm">
          <Icono aria-hidden />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" aria-label="Tema de apariencia">
        <DropdownMenuRadioGroup
          value={modo}
          onValueChange={(valor) => cambiarModo(normalizarModo(valor))}
        >
          {Object.entries(OPCIONES).map(([valor, { etiqueta, icono: IconoOpcion }]) => (
            <DropdownMenuRadioItem key={valor} value={valor}>
              <IconoOpcion aria-hidden className="size-4" />
              {etiqueta}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
