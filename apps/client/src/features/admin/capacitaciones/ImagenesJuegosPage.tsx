import { useQuery } from '@tanstack/react-query'
import { Image } from 'lucide-react'
import type { ImagenesJuegosDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { EmptyState, StatusBadge } from '../../../shared/components/ui/DataDisplay'
import { Alerta } from '../../../shared/components/ui/Field'
import { abrirEnAplicacion } from '../../../shared/lib/navegacion'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import { materialApi } from './subidaMaterial'

export function ImagenesJuegosPage({
  cursoId,
  rol,
}: {
  cursoId: string
  rol: 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR'
}) {
  const sesion = obtenerUsuarioSesion()
  const rutaCurso = `/${rol === 'SUPERVISOR' ? 'supervisor' : 'admin'}/capacitaciones/${cursoId}`
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: ['imagenes-juegos', sesion?.tenantId, sesion?.id, cursoId],
    queryFn: ({ signal }) =>
      materialApi<ImagenesJuegosDto>(
        `/api/capacitaciones/${cursoId}/imagenes-juegos`,
        'GET',
        undefined,
        signal,
      ),
    retry: false,
  })

  return (
    <AdminLayout rol={rol} modulo="Imágenes de los juegos">
      <CabeceraCapacitacion
        rol={rol}
        cursoId={cursoId}
        actual="imagenes"
        titulo={data?.titulo ?? 'Capacitación'}
        descripcion="Consulta qué fotos pide la IA para los juegos de esta capacitación."
      />
      <section
        aria-labelledby="imagenes-juegos"
        className="rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-6"
      >
        <h2 id="imagenes-juegos" className="text-lg font-semibold text-ds-text">
          Imágenes de los juegos
        </h2>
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
            {data.imagenes.map(({ id, descripcion, juegoId, juegoTitulo, completada }) => (
              <li
                key={`${juegoId}:${id}`}
                className="flex flex-wrap items-start justify-between gap-3 rounded-ds-control border border-ds-border p-4"
              >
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
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminLayout>
  )
}
