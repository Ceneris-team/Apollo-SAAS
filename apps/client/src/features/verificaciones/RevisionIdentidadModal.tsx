import {
  limpiarMotivoRechazoIdentidad,
  MAX_MOTIVO_RECHAZO_IDENTIDAD,
  validarMotivoRechazoIdentidad,
} from '@apollo/schemas'
import { Check, Maximize2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'
import { Modal } from '../../shared/components/ui/Modal'
import { claseControl, claseLabel } from '../../shared/components/ui/estilos'
import { cn } from '../../shared/lib/cn'
import { ErrorApi } from '../../shared/lib/respuestaApi'
import { notify } from '../../shared/lib/toast'
import { Documento, EstadoSolicitud, Fecha } from './DatosVerificacion'
import {
  cargarRevision,
  guardarDecision,
  mensajeError,
  type Decision,
  type Detalle,
  type Solicitud,
} from './verificacionesApi'

type Foto = { titulo: string; url: string }
type Revision = { detalle: Detalle; fotos: Foto[] }

interface Props {
  solicitud: Solicitud
  cerrar: () => void
  actualizar: () => void
}

function requiereActualizar(error: unknown) {
  return error instanceof ErrorApi && [403, 404, 409].includes(error.estado)
}

function Fotos({ fotos }: { fotos: Foto[] }) {
  const [ampliada, setAmpliada] = useState<Foto | null>(null)
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {fotos.map((foto) => (
        <button
          key={foto.titulo}
          type="button"
          className="group min-w-0 rounded-ds-control border border-ds-border p-2 text-left hover:border-primary"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true })
            setAmpliada(foto)
          }}
          aria-label={'Ampliar ' + foto.titulo}
        >
          <img
            className="aspect-[4/3] w-full rounded-lg bg-secondary object-contain"
            src={foto.url}
            alt={foto.titulo}
          />
          <span className="flex items-center justify-between px-1 pt-2 font-semibold">
            {foto.titulo}
            <Maximize2
              aria-hidden
              className="size-4 text-ds-text-secondary group-hover:text-primary"
            />
          </span>
        </button>
      ))}
      {ampliada && (
        <Modal abierto ancho={1200} titulo={ampliada.titulo} onCerrar={() => setAmpliada(null)}>
          <img
            className="mx-auto mb-5 max-h-[78dvh] w-full object-contain"
            src={ampliada.url}
            alt={ampliada.titulo}
          />
        </Modal>
      )}
    </div>
  )
}

export function RevisionIdentidadModal({ solicitud, cerrar, actualizar }: Props) {
  const [revision, setRevision] = useState<Revision | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [intento, setIntento] = useState(0)
  const [decision, setDecision] = useState<Decision['estado'] | null>(null)
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    const control = new AbortController()
    const urls: string[] = []
    async function abrir() {
      const { detalle, imagenes } = await cargarRevision(solicitud, control.signal)
      if (control.signal.aborted) return
      // No permitir una decisión si alguna de las tres fotos no se puede visualizar.
      const fotos = await Promise.all(
        imagenes.map(async ({ titulo, blob }) => {
          const imagen = new Image()
          const url = URL.createObjectURL(blob)
          urls.push(url)
          imagen.src = url
          await imagen.decode()
          return { titulo, url }
        }),
      )
      if (!control.signal.aborted) setRevision({ detalle, fotos })
    }
    abrir().catch((causa: unknown) => {
      if (!control.signal.aborted) setError(causa)
    })
    return () => {
      control.abort()
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [solicitud, intento])

  const detalle = revision?.detalle
  const persona = detalle ?? solicitud
  const nombre = persona.nombres + ' ' + persona.apellidos
  const rechazo = decision === 'RECHAZADA'
  const motivoValidado = validarMotivoRechazoIdentidad(motivo)
  const errorMotivo = motivo ? motivoValidado.error : null
  const desactualizado = requiereActualizar(error)

  async function confirmar() {
    if (
      !decision ||
      guardando ||
      desactualizado ||
      detalle?.estado !== 'PENDIENTE' ||
      detalle.requiereNuevoEnvio
    )
      return
    if (rechazo && motivoValidado.error) return
    setGuardando(true)
    setError(null)
    try {
      await guardarDecision(
        solicitud,
        rechazo
          ? { estado: 'RECHAZADA', motivoRechazo: motivoValidado.texto }
          : { estado: 'APROBADA' },
      )
      notify.success(rechazo ? 'Verificación rechazada' : 'Verificación aprobada', nombre)
      actualizar()
    } catch (causa) {
      setError(causa)
      setGuardando(false)
    }
  }

  const recargar = <Button onClick={actualizar}>Actualizar bandeja</Button>
  if (decision) {
    return (
      <Modal
        abierto
        key="confirmar"
        ancho={480}
        titulo={rechazo ? 'Rechazar verificación' : 'Aprobar verificación'}
        subtitulo={
          <>
            {nombre} · <Documento solicitud={persona} />
          </>
        }
        cierreLigero={!guardando && !motivo}
        mostrarCerrar={!guardando}
        onCerrar={() => {
          if (!guardando) cerrar()
        }}
        footer={
          <div className="flex w-full flex-wrap justify-end gap-2">
            {desactualizado ? (
              recargar
            ) : (
              <>
                <Button
                  variante="outline"
                  disabled={guardando}
                  onClick={() => {
                    setDecision(null)
                    setError(null)
                  }}
                >
                  Volver
                </Button>
                <Button
                  variante={rechazo ? 'danger' : 'primary'}
                  cargando={guardando}
                  disabled={guardando || (rechazo && !!motivoValidado.error)}
                  onClick={confirmar}
                >
                  {rechazo ? 'Confirmar rechazo' : 'Confirmar aprobación'}
                </Button>
              </>
            )}
          </div>
        }
      >
        {rechazo ? (
          <>
            <label htmlFor="motivo-rechazo" className={claseLabel}>
              Motivo del rechazo (obligatorio)
            </label>
            <textarea
              id="motivo-rechazo"
              required
              disabled={guardando || desactualizado}
              value={motivo}
              className={cn(claseControl, 'h-28 resize-y py-3')}
              aria-describedby={`ayuda-motivo contador-motivo${errorMotivo ? ' error-motivo' : ''}`}
              aria-invalid={errorMotivo ? true : undefined}
              onChange={(event) => setMotivo(event.target.value)}
              placeholder="Indica qué debe corregir el trabajador."
            />
            <p id="ayuda-motivo" className="mt-1 text-sm text-ds-text-secondary">
              El trabajador verá este motivo y podrá enviar nuevas fotos.
            </p>
            <p id="contador-motivo" className="mt-1 text-sm text-ds-text-secondary">
              {motivoValidado.cantidad} / {MAX_MOTIVO_RECHAZO_IDENTIDAD} caracteres
            </p>
            {errorMotivo && (
              <p id="error-motivo" role="alert" className="mt-1 text-sm text-destructive">
                {errorMotivo}
              </p>
            )}
          </>
        ) : (
          <p>
            Confirma que ambas caras del documento son legibles y que la selfie corresponde al
            titular.
          </p>
        )}
        {error != null && <Alerta>{mensajeError(error)}</Alerta>}
      </Modal>
    )
  }

  return (
    <Modal
      abierto
      titulo={nombre}
      subtitulo={
        <>
          <Documento solicitud={persona} /> · {persona.sede?.nombre ?? 'Sin sede'}
        </>
      }
      ancho={960}
      onCerrar={cerrar}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {desactualizado ? (
            recargar
          ) : detalle?.estado === 'PENDIENTE' && !detalle.requiereNuevoEnvio ? (
            <>
              <Button
                variante="outline"
                className="text-destructive"
                onClick={() => setDecision('RECHAZADA')}
              >
                <X aria-hidden />
                Rechazar
              </Button>
              <Button onClick={() => setDecision('APROBADA')}>
                <Check aria-hidden />
                Aprobar
              </Button>
            </>
          ) : (
            <Button variante="outline" onClick={cerrar}>
              Cerrar
            </Button>
          )}
        </div>
      }
    >
      {error != null ? (
        <div className="grid justify-items-start gap-3">
          <Alerta>
            {desactualizado
              ? mensajeError(error)
              : 'No se pudieron cargar el detalle y las tres fotos.'}
          </Alerta>
          {!desactualizado && (
            <Button
              variante="outline"
              onClick={() => {
                setError(null)
                setIntento((v) => v + 1)
              }}
            >
              Reintentar
            </Button>
          )}
        </div>
      ) : revision && detalle ? (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <EstadoSolicitud
              estado={detalle.estado}
              requiereNuevoEnvio={detalle.requiereNuevoEnvio}
            />
            <span className="text-ds-text-secondary">
              Carga del <Fecha valor={detalle.enviadoEn} />
            </span>
          </div>
          <Fotos fotos={revision.fotos} />
          {detalle.verificacion && (
            <p>
              Revisado por{' '}
              <strong>
                {detalle.verificacion.verificadoPor.nombres}{' '}
                {detalle.verificacion.verificadoPor.apellidos}
              </strong>{' '}
              el <Fecha valor={detalle.verificacion.verificadoEn} />
            </p>
          )}
          {detalle.estado === 'RECHAZADA' && (
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              <strong>Motivo del rechazo: </strong>
              {limpiarMotivoRechazoIdentidad(detalle.motivoRechazo) || 'Sin motivo registrado.'}
            </p>
          )}
        </div>
      ) : (
        <p role="status" className="py-8 text-center">
          Cargando el documento y la selfie…
        </p>
      )}
    </Modal>
  )
}
