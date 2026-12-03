import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { KeyRound } from 'lucide-react'
import { Button } from '../Button'
import { ConfirmDialog, CredentialDialog, type DatosCredencial } from '../Dialogs'
import { Field } from '../Field'
import { claseControl } from '../estilos'
import { Modal, type ModalProps } from '../Modal'

type Ejemplo = Omit<ModalProps, 'abierto' | 'onCerrar' | 'children' | 'footer'>

/** Botón que abre el modal: el foco vuelve a él al cerrar. */
function ModalDeEjemplo(props: Ejemplo) {
  const [abierto, setAbierto] = useState(false)
  const cerrar = () => setAbierto(false)
  return (
    <>
      <Button onClick={() => setAbierto(true)}>Abrir modal</Button>
      <Modal
        {...props}
        abierto={abierto}
        onCerrar={cerrar}
        footer={
          <>
            <Button variante="secondary" bloque onClick={cerrar}>
              Cancelar
            </Button>
            <Button bloque onClick={cerrar}>
              Guardar
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <Field id="ej-nombre" label="Nombre de la sede">
            <input id="ej-nombre" className={claseControl} placeholder="Planta Concentradora" />
          </Field>
          <Field id="ej-ubicacion" label="Ubicación" ayuda="Opcional">
            <input id="ej-ubicacion" className={claseControl} />
          </Field>
        </div>
      </Modal>
    </>
  )
}

const meta = {
  title: 'Componentes/Modal',
  component: ModalDeEjemplo,
  args: {
    titulo: 'Nueva sede',
    subtitulo: 'Se agregará a la empresa actual.',
    ancho: 480,
    cierreLigero: true,
    mostrarCerrar: true,
  },
  argTypes: {
    ancho: { control: 'inline-radio', options: [440, 480, 520] },
    rol: { control: 'inline-radio', options: ['dialog', 'alertdialog'] },
    icono: { table: { disable: true } },
    focoInicial: { table: { disable: true } },
  },
  parameters: {
    docs: {
      description: {
        component:
          'Modal centrado sobre el Dialog de Radix (shadcn/ui). Enfoca el primer control del cuerpo al abrir, ' +
          'confina el foco, cierra con Escape o clic fuera (`cierreLigero`) y devuelve el foco al botón de origen, ' +
          'incluso si otro modal lo sustituye. Anchos aprobados: 440, 480 y 520 px. Desactiva `cierreLigero` ' +
          'mientras se guarda o si se perderían datos. Import: `shared/components/ui/Modal`.',
      },
    },
  },
} satisfies Meta<typeof ModalDeEjemplo>

export default meta
type Story = StoryObj<typeof meta>

export const Basico: Story = { name: 'Básico' }

export const SinCierreLigero: Story = {
  name: 'Sin cierre ligero',
  args: { cierreLigero: false, subtitulo: 'Escape y clic fuera no lo cierran.' },
}

export const ConIcono: Story = {
  name: 'Encabezado con icono',
  args: {
    titulo: 'Contraseña restablecida',
    subtitulo: 'Encabezado centrado, usado en credenciales.',
    ancho: 440,
    icono: (
      <span className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-strong">
        <KeyRound aria-hidden className="size-5" />
      </span>
    ),
  },
}

export const Confirmacion: StoryObj = {
  name: 'ConfirmDialog',
  render: function Render() {
    const [abierto, setAbierto] = useState(false)
    return (
      <>
        <Button variante="danger" onClick={() => setAbierto(true)}>
          Suspender empresa
        </Button>
        <ConfirmDialog
          abierto={abierto}
          titulo="¿Suspender la empresa?"
          textoConfirmar="Suspender"
          destructiva
          onCerrar={() => setAbierto(false)}
          onConfirmar={() => setAbierto(false)}
        >
          <p>Sus usuarios no podrán iniciar sesión hasta que la reactives.</p>
        </ConfirmDialog>
      </>
    )
  },
  parameters: {
    docs: {
      description: {
        story:
          '`ConfirmDialog`: confirmación explícita (rol `alertdialog`, 440 px). Rojo solo si `destructiva`.',
      },
    },
  },
}

const CREDENCIAL: DatosCredencial = {
  titulo: '¡Administrador creado!',
  descripcion: 'Es el administrador de Empresa Demo.',
  filas: [
    { etiqueta: 'Nombre completo', valor: 'Ana Pérez Ríos' },
    { etiqueta: 'Nombre de usuario', valor: 'ana.perez' },
  ],
  password: 'Ejemplo-1234',
  notas: ['La contraseña se muestra una sola vez.', 'Deberá cambiarla al iniciar sesión.'],
}

export const Credenciales: StoryObj = {
  name: 'CredentialDialog',
  render: function Render() {
    const [datos, setDatos] = useState<DatosCredencial | null>(null)
    return (
      <>
        <Button onClick={() => setDatos(CREDENCIAL)}>Ver credenciales</Button>
        <CredentialDialog datos={datos} onCerrar={() => setDatos(null)} />
      </>
    )
  },
  parameters: {
    docs: {
      description: {
        story:
          '`CredentialDialog`: muestra una contraseña temporal una sola vez, con botón para copiarla. Datos de ejemplo.',
      },
    },
  },
}
