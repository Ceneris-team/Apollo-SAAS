import { useId, useRef, useState, type FormEvent } from 'react'
import {
  DNI_REGEX,
  CE_REGEX,
  type TipoDocumento,
  type EditarUsuarioRequestDto,
  type UsuarioListadoDto,
} from '@apollo/shared/src/dtos/usuario.dto'
import { Button } from '../../../shared/components/ui/Button'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta, Field, Select } from '../../../shared/components/ui/Field'
import { Modal } from '../../../shared/components/ui/Modal'
import { claseControl } from '../../../shared/components/ui/estilos'
import { cn } from '../../../shared/lib/cn'

const controlEditable = cn(claseControl, 'min-h-11 text-base lg:text-sm')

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
  const tipoActual = usuario.tipoDocumento ?? 'DNI'
  const dniActual = usuario.numeroDocumento ?? ''
  const [tipo, setTipo] = useState<TipoDocumento>(tipoActual)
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
    if (dni !== dniActual || tipo !== tipoActual) {
      if (!(tipo === 'DNI' ? DNI_REGEX : CE_REGEX).test(dni)) {
        setErrorDni(
          tipo === 'DNI'
            ? 'El DNI debe tener 8 dígitos numéricos'
            : 'El carné debe tener entre 9 y 12 caracteres alfanuméricos',
        )
        return
      }
      setPendiente(
        tipo === 'DNI'
          ? { ...datos, dni, numeroDocumentoAnterior: usuario.numeroDocumento }
          : { ...datos, ce: dni, numeroDocumentoAnterior: usuario.numeroDocumento },
      )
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
          <div className="grid w-full gap-2 sm:grid-cols-2 sm:gap-3">
            <Button
              variante="secondary"
              bloque
              className="min-h-11"
              onClick={onCerrar}
              disabled={guardando}
            >
              Cancelar
            </Button>
            <Button type="submit" form={id} bloque className="min-h-11" cargando={guardando}>
              Guardar cambios
            </Button>
          </div>
        }
      >
        <form id={id} onSubmit={enviar} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {error && (
            <div className="col-span-full">
              <Alerta>{error}</Alerta>
            </div>
          )}
          <Field id={`${id}-nombres`} label="Nombres">
            <input
              id={`${id}-nombres`}
              className={controlEditable}
              value={nombres}
              maxLength={120}
              required
              onChange={(e) => setNombres(e.target.value)}
            />
          </Field>
          <Field id={`${id}-apellidos`} label="Apellidos">
            <input
              id={`${id}-apellidos`}
              className={controlEditable}
              value={apellidos}
              maxLength={120}
              required
              onChange={(e) => setApellidos(e.target.value)}
            />
          </Field>
          <Field id={`${id}-email`} label="Correo electrónico">
            <input
              id={`${id}-email`}
              className={controlEditable}
              type="email"
              value={email}
              maxLength={254}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field id={`${id}-tipo`} label="Tipo de documento">
            <Select
              id={`${id}-tipo`}
              className={controlEditable}
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value as TipoDocumento)
                setDni('')
                setErrorDni(null)
              }}
            >
              <option value="DNI">DNI</option>
              <option value="CE">Carné de extranjería</option>
            </Select>
          </Field>
          <Field
            id={`${id}-dni`}
            label={tipo === 'DNI' ? 'DNI' : 'Número de carné de extranjería'}
            ayuda={tipo === 'DNI' ? '8 dígitos' : '9 a 12 caracteres alfanuméricos'}
            error={errorDni ?? undefined}
          >
            <input
              id={`${id}-dni`}
              className={controlEditable}
              value={dni}
              inputMode={tipo === 'DNI' ? 'numeric' : 'text'}
              maxLength={tipo === 'DNI' ? 8 : 12}
              autoComplete="off"
              aria-invalid={!!errorDni}
              onChange={(e) => {
                setDni(e.target.value.toUpperCase())
                setErrorDni(null)
              }}
            />
          </Field>
        </form>
      </Modal>
      <ConfirmDialog
        abierto={!!pendiente}
        titulo={
          tipo === 'DNI' ? 'Confirmar cambio de DNI' : 'Confirmar cambio de carné de extranjería'
        }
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
          {tipo === 'DNI' ? 'DNI nuevo' : 'Carné nuevo'}{' '}
          <strong>{pendiente?.dni ?? pendiente?.ce}</strong>
        </p>
      </ConfirmDialog>
    </>
  )
}
