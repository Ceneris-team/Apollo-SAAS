import { Download, Eye } from 'lucide-react'
import type { EstadoCertificadoPdf } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { Button } from '../../shared/components/ui/Button'
import { EstadoCertificado } from './EstadoCertificado'
import { useDescargarCertificado, type AvisoDescargaCertificado } from './useDescargarCertificado'

export function AccionesCertificado({
  codigo,
  estadoPdf,
}: {
  codigo: string
  estadoPdf?: EstadoCertificadoPdf
}) {
  const descarga = useDescargarCertificado(codigo)
  const inicial: AvisoDescargaCertificado | undefined =
    estadoPdf === 'PENDIENTE'
      ? { tipo: 'pendiente' }
      : estadoPdf === 'ERROR'
        ? { tipo: 'generacion' }
        : undefined
  const aviso = descarga.aviso ?? (descarga.completado ? undefined : inicial)
  const pendiente = aviso?.tipo === 'pendiente' || aviso?.tipo === 'generacion'
  const sinAcceso = aviso && ['permiso', 'sesion', 'no-encontrado'].includes(aviso.tipo)
  const disponible =
    !sinAcceso && (!!descarga.archivo || ((!inicial || descarga.completado) && !pendiente))
  const descargar = () =>
    void descarga.descargar(
      // Un estado explícito implica PDF de servidor; sin él, conservar la ruta histórica.
      estadoPdf === undefined
        ? async (signal) => {
            const { descargarDesdeLista } = await import('./descargarDesdeLista')
            if (!signal.aborted) await descargarDesdeLista(codigo, signal)
          }
        : undefined,
    )
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variante="secondary"
          className="h-auto min-h-11 max-w-full min-w-0 shrink px-2.5 py-2 text-left whitespace-normal sm:px-4"
          asChild
        >
          <a href={`/certificados/${encodeURIComponent(codigo)}/documento`}>
            <Eye className="shrink-0" aria-hidden />{' '}
            <span className="min-w-0 [overflow-wrap:anywhere]">Ver certificado</span>
          </a>
        </Button>
        {disponible && (
          <Button
            variante="secondary"
            className="h-auto min-h-11 max-w-full min-w-0 shrink px-2.5 py-2 text-left whitespace-normal sm:px-4"
            disabled={descarga.ocupado}
            onClick={descargar}
          >
            <Download className="shrink-0" aria-hidden />{' '}
            <span className="min-w-0 [overflow-wrap:anywhere]">Descargar certificado</span>
          </Button>
        )}
      </div>
      {aviso && (
        <EstadoCertificado
          aviso={aviso}
          reintentar={
            ['permiso', 'sesion', 'no-encontrado'].includes(aviso.tipo)
              ? undefined
              : pendiente || !disponible
                ? () => void descarga.cargarPdf()
                : descargar
          }
          etiqueta={pendiente ? 'Comprobar disponibilidad' : 'Reintentar'}
        />
      )}
    </div>
  )
}
