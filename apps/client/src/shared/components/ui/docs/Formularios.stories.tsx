import type { Meta, StoryObj } from '@storybook/react-vite'
import { Alerta, Field, Select } from '../Field'
import { claseControl } from '../estilos'

const meta = {
  title: 'Componentes/Formularios',
  component: Field,
  parameters: {
    docs: {
      description: {
        component:
          '`Field` pone la etiqueta encima y asocia la ayuda o el error al control (`aria-describedby`, ' +
          '`aria-invalid`). Los inputs usan la clase `claseControl` (`ui/estilos`); los selects, `Select`. ' +
          '`Alerta` es el error general de un formulario. Import: `shared/components/ui/Field`.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-[400px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Field>

export default meta
type Story = StoryObj

export const Campo: Story = {
  render: () => (
    <Field id="f-razon" label="Razón social" ayuda="Tal como figura en SUNAT.">
      <input id="f-razon" className={claseControl} placeholder="Empresa Demo S.A.C." />
    </Field>
  ),
}

export const ConError: Story = {
  name: 'Con error',
  render: () => (
    <Field id="f-ruc" label="RUC" error="El RUC debe tener 11 dígitos">
      <input id="f-ruc" className={claseControl} defaultValue="2012345" />
    </Field>
  ),
}

export const Seleccion: Story = {
  name: 'Select',
  render: () => (
    <Field id="f-sede" label="Sede">
      <Select id="f-sede" defaultValue="">
        <option value="" disabled>
          Elige una sede
        </option>
        <option>Planta Concentradora</option>
        <option>Mina Subterránea</option>
      </Select>
    </Field>
  ),
}

export const Deshabilitado: Story = {
  render: () => (
    <Field id="f-sub" label="Subdominio" ayuda="No se puede cambiar después de crear la empresa.">
      <input id="f-sub" className={claseControl} defaultValue="demo" disabled />
    </Field>
  ),
}

export const AlertaDeFormulario: Story = {
  name: 'Alerta',
  render: () => <Alerta>No se pudo guardar: el subdominio ya está registrado.</Alerta>,
}

export const FormularioCompleto: Story = {
  name: 'Formulario completo',
  render: () => (
    <form className="flex flex-col gap-3.5" onSubmit={(e) => e.preventDefault()}>
      <div className="grid grid-cols-2 gap-3">
        <Field id="fc-nombres" label="Nombres">
          <input id="fc-nombres" className={claseControl} />
        </Field>
        <Field id="fc-apellidos" label="Apellidos">
          <input id="fc-apellidos" className={claseControl} />
        </Field>
      </div>
      <Field id="fc-email" label="Correo electrónico" ayuda="Opcional para trabajadores.">
        <input id="fc-email" type="email" className={claseControl} />
      </Field>
      <Field id="fc-rol" label="Rol">
        <Select id="fc-rol">
          <option>Supervisor</option>
          <option>Trabajador</option>
        </Select>
      </Field>
    </form>
  ),
}
