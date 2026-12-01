import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { CircleX, KeyRound, Palette, Pencil } from 'lucide-react'
import { ActionMenu } from '../ActionMenu'

const meta = {
  title: 'Componentes/ActionMenu',
  component: ActionMenu,
  args: {
    etiqueta: 'Acciones para Empresa Demo',
    acciones: [
      { etiqueta: 'Editar', icono: <Pencil />, onSeleccionar: fn() },
      { etiqueta: 'Colores de la empresa', icono: <Palette />, onSeleccionar: fn() },
      {
        etiqueta: 'Restablecer clave',
        icono: <KeyRound />,
        onSeleccionar: fn(),
        deshabilitada: 'El administrador está desactivado',
      },
      { etiqueta: 'Suspender empresa', icono: <CircleX />, destructiva: true, onSeleccionar: fn() },
    ],
  },
  parameters: {
    docs: {
      description: {
        component:
          'Menú «⋯» de las filas de una tabla, sobre el DropdownMenu de Radix. Navegable con teclado ' +
          '(flechas, Inicio/Fin, Enter, Escape). Una acción `deshabilitada` muestra su motivo; `destructiva` ' +
          'se pinta en rojo. Si la acción abre un modal, el foco vuelve al botón «⋯» al cerrarlo. ' +
          'Import: `shared/components/ui/ActionMenu`.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="flex min-h-[260px] justify-end pr-8">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ActionMenu>

export default meta
export const Basico: StoryObj<typeof meta> = { name: 'Básico' }
