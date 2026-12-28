import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { Images, Search, X } from 'lucide-react'
import type {
  ImagenBancoDto,
  RespuestaSubidaImagenJuegoDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { srcSetImagenBanco } from '../../../shared/lib/imagenBanco'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { asignarImagenBancoApi, buscarImagenesBancoApi } from './imagenesJuegosApi'

export interface SelectorBancoImagenesProps {
  cursoId: string
  juegoId: string
  espacioId: string
  descripcion: string
  imagenActualUrl?: string
  onSeleccionada: (respuesta: RespuestaSubidaImagenJuegoDto) => void
  onCerrar: () => void
  onAsignandoChange?: (asignando: boolean) => void
}

const LIMITE_SUGERENCIAS = 6

export function SelectorBancoImagenes({
  cursoId,
  juegoId,
  espacioId,
  descripcion,
  imagenActualUrl,
  onSeleccionada,
  onCerrar,
  onAsignandoChange,
}: SelectorBancoImagenesProps) {
  const inputBusquedaId = useId()
  const [consultaInput, setConsultaInput] = useState('')
  const [consultaActiva, setConsultaActiva] = useState(descripcion)
  const [imagenes, setImagenes] = useState<ImagenBancoDto[]>([])
  const [cargando, setCargando] = useState(true)
  const [asignandoId, setAsignandoId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // DEF-225: informar al contenedor para bloquear otras acciones (ej. "Solo texto") durante la asignación.
  useEffect(() => {
    onAsignandoChange?.(asignandoId !== null)
  }, [asignandoId, onAsignandoChange])

  useEffect(() => {
    return () => {
      onAsignandoChange?.(false)
    }
  }, [onAsignandoChange])

  const cargarSugerencias = useCallback(async (texto: string, signal?: AbortSignal) => {
    setCargando(true)
    setError(null)
    try {
      const resultado = await buscarImagenesBancoApi({
        consulta: texto,
        limite: LIMITE_SUGERENCIAS,
        signal,
      })
      if (!signal?.aborted) setImagenes(resultado)
    } catch (e) {
      if (signal?.aborted) return
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las imágenes del banco.')
    } finally {
      if (!signal?.aborted) setCargando(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void cargarSugerencias(consultaActiva, controller.signal)
    return () => controller.abort()
  }, [consultaActiva, cargarSugerencias])

  function alBuscar(evento: FormEvent) {
    evento.preventDefault()
    const limpio = consultaInput.trim()
    setConsultaActiva(limpio || descripcion)
  }

  function verSugeridasIniciales() {
    setConsultaInput('')
    setConsultaActiva(descripcion)
  }

  async function elegirImagen(imagen: ImagenBancoDto) {
    if (asignandoId) return
    setAsignandoId(imagen.id)
    setError(null)
    try {
      const respuesta = await asignarImagenBancoApi({
        cursoId,
        juegoId,
        espacioId,
        imagenId: imagen.id,
      })
      onSeleccionada(respuesta)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo asignar la imagen del banco.')
    } finally {
      setAsignandoId(null)
    }
  }

  // DEF-223: distinguir las fotos que realmente coinciden por etiquetas de otras fotos del banco.
  const coincidentes = imagenes.filter((img) => img.coincidencia !== false)
  const otras = imagenes.filter((img) => img.coincidencia === false)
  const esBusquedaManual = consultaActiva !== descripcion
  const sinCoincidencias = !cargando && imagenes.length > 0 && coincidentes.length === 0

  function renderListaImagenes(lista: ImagenBancoDto[]) {
    return (
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {lista.map((imagen) => {
          const esActual = imagenActualUrl === imagen.url
          const asignandoEsta = asignandoId === imagen.id
          return (
            <li
              key={imagen.id}
              className="flex min-w-0 flex-col justify-between overflow-hidden rounded-ds-control border border-ds-border bg-ds-surface-subtle/30"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-ds-surface">
                <img
                  src={imagen.url}
                  srcSet={srcSetImagenBanco(imagen.url)}
                  sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
                  alt={imagen.descripcion ?? imagen.nombreOriginal}
                  className="size-full object-cover"
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-2.5">
                <div className="min-w-0 space-y-1">
                  <p
                    className="truncate text-xs font-medium text-ds-text"
                    title={imagen.descripcion ?? imagen.nombreOriginal}
                  >
                    {imagen.descripcion ?? imagen.nombreOriginal}
                  </p>
                  {imagen.etiquetas.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {imagen.etiquetas.slice(0, 4).map((etiqueta) => (
                        <span
                          key={etiqueta}
                          className="rounded border border-ds-border bg-ds-surface px-1.5 py-0.5 text-[10px] text-ds-text-secondary"
                        >
                          {etiqueta}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <Button
                  type="button"
                  variante={esActual ? 'outline' : 'primary'}
                  className="w-full text-xs"
                  disabled={asignandoId !== null}
                  onClick={() => void elegirImagen(imagen)}
                >
                  {asignandoEsta
                    ? 'Asignando…'
                    : esActual
                      ? 'Asignada actualmente'
                      : 'Usar esta imagen'}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <section
      aria-label="Banco de imágenes de la empresa"
      className="min-w-0 space-y-3 rounded-ds-control border border-ds-border bg-ds-surface p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-ds-text">
            <Images aria-hidden className="size-4 shrink-0 text-ds-accent" />
            <span>Elegir del banco de tu empresa</span>
          </div>
          <p className="mt-0.5 text-xs text-ds-text-secondary">
            {sinCoincidencias
              ? 'No hubo coincidencias por etiquetas; puedes elegir otra foto del banco o probar otra búsqueda.'
              : 'Se sugieren hasta 6 imágenes más parecidas según sus etiquetas.'}
          </p>
        </div>
        <Button
          type="button"
          variante="ghost"
          className="h-8 px-2 text-xs"
          disabled={asignandoId !== null}
          onClick={onCerrar}
        >
          <X aria-hidden className="size-4" />
          Cerrar
        </Button>
      </div>

      <form onSubmit={alBuscar} className="flex flex-wrap gap-2">
        <label htmlFor={inputBusquedaId} className="sr-only">
          Buscar por etiquetas en el banco
        </label>
        <input
          id={inputBusquedaId}
          type="search"
          value={consultaInput}
          onChange={(e) => setConsultaInput(e.target.value)}
          placeholder="Filtrar por etiquetas (ej. tablero, casco, candado)…"
          disabled={asignandoId !== null}
          className="min-w-0 flex-1 rounded-ds-control border border-ds-border bg-ds-surface px-3 py-1.5 text-sm text-ds-text placeholder:text-ds-text-secondary focus:border-ds-accent focus:outline-none"
        />
        <Button type="submit" variante="outline" disabled={cargando || asignandoId !== null}>
          <Search aria-hidden className="size-4" />
          Buscar
        </Button>
        {esBusquedaManual && (
          <Button
            type="button"
            variante="ghost"
            disabled={cargando || asignandoId !== null}
            onClick={verSugeridasIniciales}
          >
            Ver sugeridas
          </Button>
        )}
      </form>

      {error && (
        <div className="grid justify-items-start gap-2">
          <Alerta>{error}</Alerta>
          <Button
            type="button"
            variante="outline"
            disabled={cargando}
            onClick={() => void cargarSugerencias(consultaActiva)}
          >
            Reintentar
          </Button>
        </div>
      )}

      {cargando && (
        <p className="py-4 text-center text-xs text-ds-text-secondary">
          Buscando imágenes sugeridas…
        </p>
      )}

      {!cargando && !error && imagenes.length === 0 && (
        <p className="rounded-ds-control border border-dashed border-ds-border py-4 text-center text-xs text-ds-text-secondary">
          Aún no hay imágenes en el banco de tu empresa. Sube una imagen para agregarla al banco.
        </p>
      )}

      {!cargando && imagenes.length > 0 && (
        <div className="space-y-3">
          {sinCoincidencias && (
            <p
              role="status"
              className="rounded-ds-control border border-dashed border-ds-border bg-ds-surface-subtle/40 px-3 py-2 text-xs text-ds-text-secondary"
            >
              {esBusquedaManual
                ? `No encontramos fotos parecidas a “${consultaActiva}”.`
                : 'No encontramos fotos parecidas a la descripción de este espacio.'}
            </p>
          )}

          {coincidentes.length > 0 && renderListaImagenes(coincidentes)}

          {otras.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-ds-text-secondary">Otras fotos del banco</p>
              {renderListaImagenes(otras)}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
