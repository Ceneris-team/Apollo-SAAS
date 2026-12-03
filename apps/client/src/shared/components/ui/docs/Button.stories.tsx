import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { Download, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Button, IconButton } from '../Button'

const meta = {
  title: 'Componentes/Button',
  component: Button,
  args: { children: 'Guardar', onClick: fn() },
  argTypes: {
    variante: {
      control: 'inline-radio',
      options: ['primary', 'secondary', 'danger', 'ghost', 'outline'],
    },
    cargando: { control: 'boolean' },
    bloque: { control: 'boolean' },
    disabled: { control: 'boolean' },
    asChild: { table: { disable: true } },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Botón del sistema de diseño (42 px, radio 6 px). Una sola acción `primary` por vista o modal; ' +
          '`danger` solo para acciones destructivas. `cargando` muestra un spinner y bloquea el botón para ' +
          'evitar envíos duplicados. Import: `shared/components/ui/Button`.',
      },
    },
  },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

export const Primario: Story = {}

export const Variantes: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-3">
      <Button {...args} variante="primary">
        Primario
      </Button>
      <Button {...args} variante="secondary">
        Secundario
      </Button>
      <Button {...args} variante="outline">
        Outline
      </Button>
      <Button {...args} variante="ghost">
        Ghost
      </Button>
      <Button {...args} variante="danger">
        Eliminar
      </Button>
    </div>
  ),
}

export const ConIcono: Story = {
  name: 'Con icono',
  render: (args) => (
    <div className="flex flex-wrap gap-3">
      <Button {...args}>
        <Plus aria-hidden />
        Nueva empresa
      </Button>
      <Button {...args} variante="outline">
        <Download aria-hidden />
        Exportar
      </Button>
      <Button {...args} variante="danger">
        <Trash2 aria-hidden />
        Eliminar
      </Button>
    </div>
  ),
}

export const Cargando: Story = { args: { cargando: true, children: 'Guardando…' } }

export const Deshabilitado: Story = { args: { disabled: true } }

export const Bloque: Story = {
  name: 'Bloque (pie de modal)',
  render: (args) => (
    <div className="flex w-[400px] gap-3">
      <Button {...args} variante="secondary" bloque>
        Cancelar
      </Button>
      <Button {...args} bloque>
        Confirmar
      </Button>
    </div>
  ),
}

export const ComoEnlace: Story = {
  name: 'Como enlace (asChild)',
  render: () => (
    <Button asChild variante="outline">
      <a href="#ejemplo">Ir a Usuarios</a>
    </Button>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Con `asChild` el estilo se aplica al hijo (p. ej. un `<a>`) en vez de renderizar un `<button>`.',
      },
    },
  },
}

export const BotonDeIcono: Story = {
  name: 'IconButton',
  render: () => (
    <div className="flex items-center gap-2">
      <IconButton etiqueta="Editar">
        <Pencil aria-hidden />
      </IconButton>
      <IconButton etiqueta="Cerrar" tamano="sm">
        <X aria-hidden />
      </IconButton>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '`IconButton` exige `etiqueta`: es el nombre accesible y el tooltip nativo. Tamaños `md` (42 px) y `sm` (32 px).',
      },
    },
  },
}
