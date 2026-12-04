import { useId, useRef, useState, type FormEvent } from 'react'
import {
  DNI_REGEX,
  type EditarUsuarioRequestDto,
  type UsuarioListadoDto,
} from '@apollo/shared/src/dtos/usuario.dto'
import { Button } from '../../../shared/components/ui/Button'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { Modal } from '../../../shared/components/ui/Modal'
import { claseControl } from '../../../shared/components/ui/estilos'

export function EditarUsuarioModal({
  usuario,
  guardar,
  onGuardado,
  onCerrar,
}: {
  usuario: UsuarioListadoDto
  guardar: (datos: EditarUsuarioRequestDto) => Promise<UsuarioListadoDto>
  onGuardado: (usuario: UsuarioListadoDto) => void
  onCerrar: () => void
}) {
  const id = useId()
  const dniActual = usuario.tipoDocumento === 'DNI' ? (usuario.numeroDocumento ?? '') : ''
  const [nombres, setNombres] = useState(usuario.nombres)
  const [apellidos, setApellidos] = useState(usuario.apellidos)
  const [email, setEmail] = useState(usuario.email ?? '')
  const [dni, setDni] = useState(dniActual)
  const [pendiente, setPendiente] = useState<EditarUsuarioRequestDto | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorDni, setErrorDni] = useState<string | null>(null)
  const enviando = useRef(false)

  async function guardarCambios(datos: EditarUsuarioRequestDto) {
    if (enviando.current) return
    enviando.current = true
    setGuardando(true)
    setError(null)
    try {
      onGuardado(await guardar(datos))
    } catch (err) {
      setPendiente(null)
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el usuario')
    } finally {
      enviando.current = false
      setGuardando(false)
    }
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    const datos = {
      ...(nombres.trim() !== usuario.nombres && { nombres: nombres.trim() }),
      ...(apellidos.trim() !== usuario.apellidos && { apellidos: apellidos.trim() }),
      ...(email.trim() !== (usuario.email ?? '') && { email: email.trim() || null }),
    }
    if (!nombres.trim() || !apellidos.trim()) {
      setError('Ingresa los nombres y apellidos')
      return
    }
    if (dni !== dniActual) {
      if (!DNI_REGEX.test(dni)) {
        setErrorDni('El DNI debe tener 8 dígitos numéricos')
        return
      }
      setPendiente({ ...datos, dni, numeroDocumentoAnterior: usuario.numeroDocumento })
    } else if (Object.keys(datos).length) {
      void guardarCambios(datos)
    } else {
      onCerrar()
    }
  }

  return (
    <>
      <Modal
        abierto
        onCerrar={() => {
          if (!guardando) onCerrar()
        }}
        titulo="Editar datos del usuario"
        subtitulo={`@${usuario.usuario}`}
        cierreLigero={!guardando}
        footer={
          <>
            <Button variante="secondary" bloque onClick={onCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" form={id} bloque cargando={guardando}>
              Guardar cambios
            </Button>
          </>
        }
      >
        <form id={id} onSubmit={enviar} className="flex flex-col gap-3.5">
          {error && <Alerta>{error}</Alerta>}
          <Field id={`${id}-nombres`} label="Nombres">
            <input
              id={`${id}-nombres`}
              className={claseControl}
              value={nombres}
              maxLength={120}
              required
              onChange={(e) => setNombres(e.target.value)}
            />
          </Field>
          <Field id={`${id}-apellidos`} label="Apellidos">
            <input
              id={`${id}-apellidos`}
              className={claseControl}
              value={apellidos}
              maxLength={120}
              required
              onChange={(e) => setApellidos(e.target.value)}
            />
          </Field>
          <Field id={`${id}-email`} label="Correo electrónico">
            <input
              id={`${id}-email`}
              className={claseControl}
              type="email"
              value={email}
              maxLength={254}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field id={`${id}-dni`} label="DNI" ayuda="8 dígitos" error={errorDni ?? undefined}>
            <input
              id={`${id}-dni`}
              className={claseControl}
              value={dni}
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={!!errorDni}
              onChange={(e) => {
                setDni(e.target.value)
                setErrorDni(null)
              }}
            />
          </Field>
        </form>
      </Modal>
      <ConfirmDialog
        abierto={!!pendiente}
        titulo="Confirmar cambio de DNI"
        textoConfirmar="Guardar cambios"
        cargando={guardando}
        onConfirmar={() => {
          if (pendiente) void guardarCambios(pendiente)
        }}
        onCerrar={() => setPendiente(null)}
      >
        <p>
          Documento anterior{' '}
          <strong>
            {usuario.numeroDocumento
              ? `${usuario.tipoDocumento ?? ''} ${usuario.numeroDocumento}`.trim()
              : 'Sin documento'}
          </strong>
        </p>
        <p>
          DNI nuevo <strong>{pendiente?.dni}</strong>
        </p>
      </ConfirmDialog>
    </>
  )
}
