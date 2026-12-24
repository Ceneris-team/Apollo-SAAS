import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Signature } from 'lucide-react'
import { MAX_FIRMAS_CERTIFICADO } from '@apollo/schemas'
import type {
  ConfiguracionCertificadoCursoDto,
  FirmaCertificadoDto,
} from '@apollo/shared/src/dtos/firmas.dto'
import { Button } from '../../shared/components/ui/Button'
import { Alerta, Select } from '../../shared/components/ui/Field'
import { abrirEnAplicacion } from '../../shared/lib/navegacion'
import { notify } from '../../shared/lib/toast'
import { ErrorCargaFirmas } from './ErrorCargaFirmas'
import { firmaConfigurable } from './firmas.types'
import {
  configuracionCertificado,
  configuracionCertificadoConsulta,
  ErrorFirmas,
  firmasConsulta,
  imagenFirmaUrl,
} from './firmasApi'

export function ConfiguracionCertificado(props: { cursoId: string; empresaId?: string }) {
  const { cursoId, empresaId } = props
  const catalogo = useQuery(firmasConsulta(empresaId))
  const configuracion = useQuery(configuracionCertificadoConsulta(cursoId, empresaId))
  const error = configuracion.error ?? catalogo.error
  const hayDatos = Boolean(configuracion.data && catalogo.data)
  const mostrarFormulario =
    hayDatos &&
    [configuracion.error, catalogo.error].every(
      (fallo) => !fallo || (fallo instanceof ErrorFirmas && fallo.temporal),
    )
  if (!hayDatos && !error) return <p role="status">Cargando fecha límite y firmas…</p>
  return (
    <>
      {error && (
        <ErrorCargaFirmas
          error={error}
          cargando={configuracion.isFetching || catalogo.isFetching}
          hayDatos={mostrarFormulario}
          reintentar={() => {
            if (configuracion.error) void configuracion.refetch()
            if (catalogo.error) void catalogo.refetch()
          }}
        />
      )}
      {mostrarFormulario && configuracion.data && catalogo.data && (
        <Formulario
          {...props}
          inicial={configuracion.data}
          firmas={catalogo.data}
          versionCatalogo={catalogo.dataUpdatedAt}
        />
      )}
    </>
  )
}

function Formulario({
  cursoId,
  empresaId,
  inicial,
  firmas,
  versionCatalogo,
}: {
  cursoId: string
  empresaId?: string
  inicial: ConfiguracionCertificadoCursoDto
  firmas: FirmaCertificadoDto[]
  versionCatalogo: number
}) {
  const consultas = useQueryClient()
  const [fechaEditada, setFechaEditada] = useState<string | null>(null)
  const [firmasEditadas, setFirmasEditadas] = useState<string[] | null>(null)
  const fecha = fechaEditada ?? inicial.fechaLimite ?? ''
  const seleccion = firmasEditadas ?? inicial.firmaIds.slice(0, MAX_FIRMAS_CERTIFICADO)
  const firmasIncompletas = seleccion.some(
    (id) => id && !firmas.some((firma) => firma.id === id && firmaConfigurable(firma)),
  )
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (firmasIncompletas) return
    setGuardando(true)
    setMensaje('')
    setError('')
    try {
      const configuracion = await configuracionCertificado(cursoId, empresaId, {
        fechaLimite: fecha || null,
        firmaIds: seleccion.filter(Boolean),
      })
      const { queryKey } = configuracionCertificadoConsulta(cursoId, empresaId)
      await consultas.cancelQueries({ queryKey })
      consultas.setQueryData(queryKey, configuracion)
      void consultas.invalidateQueries({ queryKey: firmasConsulta(empresaId).queryKey })
      setFechaEditada(null)
      setFirmasEditadas(null)
      setMensaje('Configuración guardada.')
      notify.success('Configuración del certificado guardada correctamente')
    } catch (fallo) {
      const detalle =
        fallo instanceof Error ? fallo.message : 'No se pudo guardar la configuración.'
      setError(detalle)
      notify.error('No se pudo guardar la configuración del certificado', { message: detalle })
    } finally {
      setGuardando(false)
    }
  }

  const campo = 'rounded-ds-control border border-ds-border bg-ds-bg p-2'
  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' }).format(new Date())

  return (
    <form
      className="grid gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-4"
      onSubmit={(e) => void guardar(e)}
    >
      <div className="grid gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <CalendarDays size={18} /> Fecha límite del curso
        </h2>
        <label className="grid w-fit gap-1 text-sm font-medium">
          Fecha límite general (opcional)
          <input
            className={campo}
            type="date"
            value={fecha}
            min={fecha === inicial.fechaLimite && fecha < hoy ? fecha : hoy}
            disabled={guardando}
            onChange={(e) => {
              setFechaEditada(e.target.value)
              setMensaje('')
            }}
          />
        </label>
        <p className="text-sm text-ds-text-secondary">
          Se usa para las asignaciones directas y los puestos sin fecha propia. Hora de Perú.
        </p>
      </div>
      <fieldset className="grid min-w-0 gap-2 border-t border-ds-border pt-3" disabled={guardando}>
        <legend className="sr-only">Firmas del certificado</legend>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Signature size={18} /> Firmas del certificado
        </h2>
        <p className="text-sm text-ds-text-secondary">
          Asigna hasta {MAX_FIRMAS_CERTIFICADO} firmas distintas del catálogo. Si dejas ambos campos
          vacíos, se usarán las firmas predeterminadas de la empresa.
        </p>
        {firmas.length ? (
          Array.from({ length: MAX_FIRMAS_CERTIFICADO }, (_, i) => {
            const asignada = firmas.find(({ id }) => id === seleccion[i])
            return (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <label className="grid min-w-36 flex-1 gap-1 text-sm font-medium">
                  Firma {i + 1}
                  <Select
                    value={seleccion[i] ?? ''}
                    onChange={(e) => {
                      const siguiente = [...seleccion]
                      siguiente[i] = e.target.value
                      setFirmasEditadas(siguiente)
                      setMensaje('')
                    }}
                  >
                    <option value="">Sin firma</option>
                    {firmas
                      .filter(({ id }) => seleccion[i] === id || !seleccion.includes(id))
                      .map((firma) => (
                        <option
                          key={firma.id}
                          value={firma.id}
                          disabled={!firmaConfigurable(firma)}
                        >
                          {firma.nombre}
                          {firma.cargo ? ` · ${firma.cargo}` : ''}
                        </option>
                      ))}
                  </Select>
                </label>
                {asignada && !asignada.sinImagen && (
                  <img
                    src={imagenFirmaUrl(asignada.id, empresaId, versionCatalogo)}
                    alt={`Firma de ${asignada.nombre}`}
                    className="h-10 w-20 rounded-ds-control border border-ds-border bg-white object-contain p-1"
                  />
                )}
              </div>
            )
          })
        ) : (
          <p className="text-sm">La empresa aún no tiene firmas registradas.</p>
        )}
        {!empresaId && (
          <a
            className="w-fit text-sm text-ds-accent underline"
            href="/admin/firmas"
            onClick={abrirEnAplicacion}
          >
            Administrar firmas
          </a>
        )}
      </fieldset>
      {firmasIncompletas && (
        <Alerta>Completa las firmas seleccionadas en el catálogo o quítalas para guardar.</Alerta>
      )}
      <Button type="submit" className="w-fit" cargando={guardando} disabled={firmasIncompletas}>
        Guardar fecha y firmas
      </Button>
      {mensaje && <p role="status">{mensaje}</p>}
      {error && <Alerta>{error}</Alerta>}
    </form>
  )
}
