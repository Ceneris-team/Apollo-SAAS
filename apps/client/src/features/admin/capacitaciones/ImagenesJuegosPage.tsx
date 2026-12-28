import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Image, Lock } from 'lucide-react'
import type {
  ImagenesJuegosDto,
  RespuestaSoloTextoImagenJuegoDto,
  RespuestaSubidaImagenJuegoDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { EmptyState, StatusBadge } from '../../../shared/components/ui/DataDisplay'
import { Alerta } from '../../../shared/components/ui/Field'
import { abrirEnAplicacion } from '../../../shared/lib/navegacion'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import { CargaImagenEspacio } from './CargaImagenEspacio'
import { materialApi } from './subidaMaterial'

export function ImagenesJuegosPage({
  cursoId,
  rol,
}: {
  cursoId: string
  rol: 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR'
}) {
  const sesion = obtenerUsuarioSesion()
  const queryClient = useQueryClient()
  const rutaCurso = `/${rol === 'SUPERVISOR' ? 'supervisor' : 'admin'}/capacitaciones/${cursoId}`
  const queryKey = ['imagenes-juegos', sesion?.tenantId, sesion?.id, cursoId] as const
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      materialApi<ImagenesJuegosDto>(
        `/api/capacitaciones/${cursoId}/imagenes-juegos`,
        'GET',
        undefined,
        signal,
      ),
    retry: false,
  })

  function registrarImagenSubida(respuesta: RespuestaSubidaImagenJuegoDto) {
    queryClient.setQueryData<ImagenesJuegosDto>(queryKey, (actual) => {
      if (!actual) return actual
      return {
        ...actual,
        imagenes: actual.imagenes.map((item) =>
          item.juegoId === respuesta.juegoId && item.id === respuesta.espacioId
            ? { ...item, completada: true, imagenUrl: respuesta.imagen.url, soloTexto: undefined }
            : item,
        ),
      }
    })
  }

  function registrarSoloTexto(respuesta: RespuestaSoloTextoImagenJuegoDto) {
    queryClient.setQueryData<ImagenesJuegosDto>(queryKey, (actual) => {
      if (!actual) return actual
      return {
        ...actual,
        imagenes: actual.imagenes.map((item) =>
          item.juegoId === respuesta.juegoId && item.id === respuesta.espacioId
            ? { ...item, completada: true, soloTexto: true, imagenUrl: undefined }
            : item,
        ),
      }
    })
  }

  return (
    <AdminLayout rol={rol} modulo="Imágenes de los juegos">
      <CabeceraCapacitacion
        rol={rol}
        cursoId={cursoId}
        actual="imagenes"
        titulo={data?.titulo ?? 'Capacitación'}
        descripcion="Consulta qué fotos pide la IA para los juegos y sube imágenes optimizadas al banco de la empresa."
      />
      <section
        aria-labelledby="imagenes-juegos"
        className="rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-6"
      >
        <h2 id="imagenes-juegos" className="text-lg font-semibold text-ds-text">
          Imágenes de los juegos
        </h2>
        {data?.motivoSoloLectura && (
          <p
            role="status"
            className="mt-3 flex items-start gap-2 rounded-ds-control border border-ds-border bg-ds-surface-subtle px-3 py-2.5 text-sm text-ds-text-secondary"
          >
            <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-ds-text-secondary" />
            <span>{data.motivoSoloLectura}</span>
          </p>
        )}
        {isPending && <EmptyState titulo="Cargando imágenes solicitadas…" />}
        {error && (
          <div className="mt-4 grid justify-items-start gap-3">
            <Alerta>{error.message}</Alerta>
            <Button variante="outline" disabled={isFetching} onClick={() => void refetch()}>
              Reintentar
            </Button>
          </div>
        )}
        {data?.imagenes.length === 0 && !error && (
          <EmptyState icono={<Image />} titulo="Aún no hay imágenes solicitadas" />
        )}
        {!!data?.imagenes.length && (
          <ul className="mt-4 grid grid-cols-1 gap-3">
            {data.imagenes.map(
              ({
                id,
                descripcion,
                juegoId,
                juegoTitulo,
                completada,
                imagenUrl,
                soloTexto,
                motivoSoloLectura,
              }) => (
                <li
                  key={`${juegoId}:${id}`}
                  className="min-w-0 rounded-ds-control border border-ds-border p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-48">
                      <a
                        href={`${rutaCurso}/capsulas/${juegoId}/juego`}
                        onClick={abrirEnAplicacion}
                        className="break-words text-sm font-semibold text-ds-accent underline underline-offset-2"
                      >
                        {juegoTitulo}
                      </a>
                      <p className="mt-1 break-words text-sm text-ds-text">{descripcion}</p>
                    </div>
                    <StatusBadge activo={completada}>
                      {completada ? 'Completado' : 'Pendiente'}
                    </StatusBadge>
                  </div>
                  <CargaImagenEspacio
                    cursoId={cursoId}
                    juegoId={juegoId}
                    espacioId={id}
                    descripcion={descripcion}
                    completada={completada}
                    imagenUrl={imagenUrl}
                    soloTexto={soloTexto}
                    soloLecturaMotivo={motivoSoloLectura ?? data.motivoSoloLectura}
                    onSubidaExitosa={registrarImagenSubida}
                    onMarcadoSoloTexto={registrarSoloTexto}
                  />
                </li>
              ),
            )}
          </ul>
        )}
      </section>
    </AdminLayout>
  )
}
