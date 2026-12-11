import type { Meta, StoryObj } from '@storybook/react-vite'
import { BarraUso, BarraUsoCompacta } from '../UsoLimite'

const GB = 1_000_000_000

const meta = {
  title: 'Componentes/UsoLimite',
  component: BarraUso,
  parameters: {
    docs: {
      description: {
        component:
          'Uso de un límite del plan (HU-03): verde por debajo del 80 %, ámbar desde el 80 % y ' +
          'rojo al 100 %. Los colores son de **estado** (fijos), no de la marca. `BarraUso` va en ' +
          'el modal de límites y expone `role="meter"` con el detalle para lectores de pantalla; ' +
          '`BarraUsoCompacta` cabe en una celda de tabla. El porcentaje se trunca: 99,9 % no se ' +
          'muestra como 100 %. Import: `shared/components/ui/UsoLimite`.',
      },
    },
  },
  args: { recurso: 'USUARIOS', uso: 120, limite: 250 },
  decorators: [
    (Story) => (
      <div className="w-[360px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof BarraUso>

export default meta
type Story = StoryObj<typeof meta>

export const Normal: Story = {}

export const Cercano: Story = {
  name: 'Cerca del límite (80 %)',
  args: { recurso: 'ALMACENAMIENTO', uso: 4.2 * GB, limite: 5 * GB },
}

export const Alcanzado: Story = {
  name: 'Límite alcanzado',
  args: { recurso: 'CREDITOS_IA', uso: 500, limite: 500 },
}

export const Compacta: Story = {
  name: 'BarraUsoCompacta (celda de tabla)',
  render: () => (
    <div className="flex flex-col gap-2 rounded-ds-card bg-card p-4">
      <BarraUsoCompacta recurso="USUARIOS" uso={120} limite={250} />
      <BarraUsoCompacta recurso="ALMACENAMIENTO" uso={4.2 * GB} limite={5 * GB} />
      <BarraUsoCompacta recurso="CREDITOS_IA" uso={500} limite={500} />
    </div>
  ),
}
