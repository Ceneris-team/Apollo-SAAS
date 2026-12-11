import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Combobox, type OpcionCombobox } from '../Combobox'
import { Field } from '../Field'

const SEDES: OpcionCombobox[] = [
  { valor: 's1', etiqueta: 'Planta Lurín' },
  { valor: 's2', etiqueta: 'Almacén Callao' },
  { valor: 's3', etiqueta: 'Oficina Central' },
  { valor: 's4', etiqueta: 'Mina Subterránea Ñaña' },
  { valor: 's5', etiqueta: 'Planta Concentradora' },
]

const meta = {
  title: 'Componentes/Combobox',
  component: Combobox,
  parameters: {
    docs: {
      description: {
        component:
          'Selector en el que se escribe para filtrar (patrón combobox + listbox de WAI-ARIA). ' +
          'Busca sin tildes ni mayúsculas: «lurin» encuentra «Planta Lurín». `valor` vacío ' +
          'equivale a «todos» y se ofrece siempre primero con `textoTodos`. Teclado: ↑ ↓ para ' +
          'moverse, Enter para elegir, Escape para cerrar. Se usa en los filtros de listados. ' +
          'Import: `shared/components/ui/Combobox`.',
      },
    },
  },
  args: {
    id: 'combo-sede',
    valor: '',
    opciones: SEDES,
    textoTodos: 'Todas las sedes',
    onCambio: () => {},
  },
  decorators: [
    (Story) => (
      <div className="h-[340px] w-[320px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Combobox>

export default meta
type Story = StoryObj<typeof meta>

/** Con estado, como en un filtro real: escribe «lurin» o «nana». */
function ComboboxConEstado(props: Partial<React.ComponentProps<typeof Combobox>>) {
  const [valor, setValor] = useState(props.valor ?? '')
  const elegida = SEDES.find((s) => s.valor === valor)
  return (
    <div className="flex flex-col gap-2">
      <Field id="combo-sede" label="Sede">
        <Combobox
          id="combo-sede"
          valor={valor}
          opciones={props.opciones ?? SEDES}
          textoTodos={props.textoTodos ?? 'Todas las sedes'}
          onCambio={setValor}
        />
      </Field>
      <p className="text-[12px] text-muted-foreground">
        Filtro: <strong className="text-foreground">{elegida?.etiqueta ?? 'todas'}</strong>
      </p>
    </div>
  )
}

export const Filtro: Story = {
  render: () => <ComboboxConEstado />,
}

export const ConValorElegido: Story = {
  name: 'Con un valor elegido',
  render: () => <ComboboxConEstado valor="s1" />,
}

export const SinCoincidencias: Story = {
  name: 'Lista vacía',
  parameters: {
    docs: {
      description: { story: 'Sin opciones solo se ofrece «todos».' },
    },
  },
  render: () => <ComboboxConEstado opciones={[]} textoTodos="Todas las áreas" />,
}
