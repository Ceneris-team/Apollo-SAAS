import type { Meta, StoryObj } from '@storybook/react-vite'
import { ContextoModoTema } from '../../../lib/modoTema'
import { notify } from '../../../lib/toast'
import { Button } from '../Button'
import { Toaster } from '../sonner'

const meta = {
  title: 'Componentes/Toaster',
  component: Toaster,
  parameters: {
    docs: {
      description: {
        component:
          'Avisos breves (sonner) con estilo de pastilla marina. `Toaster` se monta una sola vez ' +
          'en los providers de la app; las pantallas no lo usan directo, sino `notify` ' +
          '(`shared/lib/toast`): `notify.success`, `notify.error` (toma el mensaje de error de la ' +
          'API si viene), `notify.info` y `notify.promise` para tareas largas. Sigue el modo ' +
          'claro u oscuro de la app.',
      },
    },
  },
  decorators: [
    (Story, context) => {
      // Mismo modo que el selector claro/oscuro de la barra (addon-themes).
      const resuelto = context.globals.theme === 'dark' ? 'dark' : 'light'
      return (
        <ContextoModoTema.Provider value={{ modo: resuelto, resuelto, cambiarModo: () => {} }}>
          <div className="min-h-[220px]">
            <Story />
          </div>
        </ContextoModoTema.Provider>
      )
    },
  ],
} satisfies Meta<typeof Toaster>

export default meta
type Story = StoryObj<typeof meta>

export const Avisos: Story = {
  render: () => (
    <>
      <Toaster position="bottom-center" />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => notify.success('Sede creada', 'Planta Lurín ya admite usuarios.')}>
          Éxito
        </Button>
        <Button
          variante="secondary"
          onClick={() =>
            notify.error('No se pudo guardar', {
              response: { data: { message: 'Ya existe una sede con ese nombre en tu empresa' } },
            })
          }
        >
          Error de la API
        </Button>
        <Button variante="secondary" onClick={() => notify.info('Cambios guardados')}>
          Información
        </Button>
        <Button
          variante="ghost"
          onClick={() =>
            void notify.promise(new Promise((ok) => setTimeout(ok, 1500)), {
              loading: 'Subiendo material…',
              success: 'Material listo',
              error: 'No se pudo subir',
            })
          }
        >
          Tarea larga
        </Button>
      </div>
    </>
  ),
}
