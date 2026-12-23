import { useId, useRef, useState, type FormEvent } from 'react'
import { limpiarMotivoRechazoIdentidad } from '@apollo/schemas'
import { Button } from '../../shared/components/ui/Button'
import { Alerta, Field } from '../../shared/components/ui/Field'
import { Modal } from '../../shared/components/ui/Modal'
import { claseControl } from '../../shared/components/ui/estilos'
import { FirmaDropzone } from './FirmaDropzone'
import type { EdicionFirma, GuardarFirma } from './firmas.types'

interface FirmaModalProps {
  edicion: EdicionFirma
  onCerrar: () => void
  onGuardar: (datos: GuardarFirma) => Promise<void>
}

export function FirmaModal({ edicion, onCerrar, onGuardar }: FirmaModalProps) {
  const id = useId()
  const firma = edicion.modo === 'editar' ? edicion.firma : undefined
  const nombreRef = useRef<HTMLInputElement>(null)
  const cargoRef = useRef<HTMLInputElement>(null)
  const [nombre, setNombre] = useState(firma?.nombre ?? '')
  const [cargo, setCargo] = useState(firma?.cargo ?? '')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [errorNombre, setErrorNombre] = useState<string>()
  const [errorCargo, setErrorCargo] = useState<string>()
  const [errorImagen, setErrorImagen] = useState<string>()
  const [errorEnvio, setErrorEnvio] = useState<string>()
  const [guardando, setGuardando] = useState(false)

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (guardando) return

    const nombreLimpio = nombre.trim()
    const cargoLimpio = cargo.trim()
    const faltaImagen = !archivo && (!firma || firma.sinImagen)
    const visible = /[\p{L}\p{N}\p{P}\p{S}]/u
    const nombreValido = visible.test(limpiarMotivoRechazoIdentidad(nombreLimpio))
    const cargoValido = visible.test(limpiarMotivoRechazoIdentidad(cargoLimpio))
    setErrorNombre(nombreValido ? undefined : 'Ingresa el nombre del firmante.')
    setErrorCargo(cargoValido ? undefined : 'Ingresa el cargo del firmante.')
    if (faltaImagen && !errorImagen) setErrorImagen('Adjunta la imagen de la firma.')
    if (!nombreValido) nombreRef.current?.focus()
    else if (!cargoValido) cargoRef.current?.focus()
    if (!nombreValido || !cargoValido || errorImagen || faltaImagen) return

    const datos = { nombre: nombreLimpio, cargo: cargoLimpio }
    setErrorEnvio(undefined)
    setGuardando(true)
    try {
      if (edicion.modo === 'editar') {
        await onGuardar({
          ...datos,
          modo: 'editar',
          id: edicion.firma.id,
          imagen: archivo ?? undefined,
        })
      } else if (archivo) {
        await onGuardar({ ...datos, modo: 'crear', imagen: archivo })
      }
      onCerrar()
    } catch (fallo) {
      setErrorEnvio(fallo instanceof Error ? fallo.message : 'No se pudo guardar la firma.')
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto
      titulo={firma ? 'Editar firma' : 'Nueva firma'}
      subtitulo={
        firma
          ? undefined
          : 'Registra una firma para reutilizarla en los certificados de tus cursos.'
      }
      ancho={480}
      cierreLigero={!guardando}
      mostrarCerrar={!guardando}
      onCerrar={onCerrar}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <Button type="button" variante="outline" disabled={guardando} onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="submit" form={id} cargando={guardando}>
            Guardar firma
          </Button>
        </div>
      }
    >
      <form id={id} noValidate className="grid gap-4" onSubmit={(evento) => void guardar(evento)}>
        <fieldset className="grid min-w-0 gap-4" disabled={guardando}>
          <Field id={`${id}-nombre`} label="Nombre del firmante" error={errorNombre}>
            <input
              ref={nombreRef}
              id={`${id}-nombre`}
              className={claseControl}
              required
              maxLength={150}
              placeholder="Ej. Roberto Mendoza"
              value={nombre}
              onChange={(evento) => {
                setNombre(evento.target.value)
                setErrorNombre(undefined)
                setErrorEnvio(undefined)
              }}
            />
          </Field>
          <Field id={`${id}-cargo`} label="Cargo" error={errorCargo}>
            <input
              ref={cargoRef}
              id={`${id}-cargo`}
              className={claseControl}
              maxLength={150}
              required
              placeholder="Ej. Supervisor SST"
              value={cargo}
              onChange={(evento) => {
                setCargo(evento.target.value)
                setErrorCargo(undefined)
                setErrorEnvio(undefined)
              }}
            />
          </Field>
          <FirmaDropzone
            archivo={archivo}
            imagenActual={edicion.modo === 'editar' ? edicion.imagenActual : undefined}
            error={errorImagen}
            deshabilitado={guardando}
            onCambio={(cambio) => {
              setArchivo(cambio.archivo)
              setErrorImagen(cambio.error)
              setErrorEnvio(undefined)
            }}
          />
        </fieldset>
        {errorEnvio && <Alerta>{errorEnvio}</Alerta>}
      </form>
    </Modal>
  )
}
