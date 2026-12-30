import { AlertCircle, Clock, LoaderCircle, RotateCcw, ShieldAlert, WifiOff } from 'lucide-react'
import { cn } from '../../shared/lib/cn'
import type { AvisoDescargaCertificado } from './useDescargarCertificado'

const estados = {
  procesando: {
    titulo: 'Preparando tu certificado…',
    detalle: 'Estamos consultando el documento PDF.',
    Icono: LoaderCircle,
    tono: 'info',
  },
  pendiente: {
    titulo: 'Certificado en preparación',
    detalle: 'Tu aprobación está registrada. Comprueba la disponibilidad en unos momentos.',
    Icono: Clock,
    tono: 'aviso',
  },
  generacion: {
    titulo: 'No se pudo generar el certificado',
    detalle: 'Tu aprobación sigue registrada. Inténtalo nuevamente más tarde.',
    Icono: AlertCircle,
    tono: 'error',
  },
  conexion: {
    titulo: 'Sin conexión',
    detalle: 'Comprueba tu conexión a internet y vuelve a intentarlo.',
    Icono: WifiOff,
    tono: 'aviso',
  },
  sesion: {
    titulo: 'Sesión expirada',
    detalle: 'Inicia sesión nuevamente para acceder al certificado.',
    Icono: ShieldAlert,
    tono: 'aviso',
  },
  permiso: {
    titulo: 'Acceso no disponible',
    detalle: 'No tienes permiso para acceder a este documento.',
    Icono: ShieldAlert,
    tono: 'error',
  },
  'no-encontrado': {
    titulo: 'Certificado no encontrado',
    detalle: 'El documento no está disponible. Consulta con tu administrador.',
    Icono: AlertCircle,
    tono: 'error',
  },
  error: {
    titulo: 'No se pudo completar la operación',
    detalle: '',
    Icono: AlertCircle,
    tono: 'error',
  },
} as const

export function EstadoCertificado({
  aviso,
  reintentar,
  etiqueta = 'Reintentar',
}: {
  aviso: AvisoDescargaCertificado
  reintentar?: () => void
  etiqueta?: string
}) {
  const { titulo, detalle, Icono, tono } = estados[aviso.tipo]
  const procesando = aviso.tipo === 'procesando'
  const permiteReintentar = !['sesion', 'permiso', 'no-encontrado'].includes(aviso.tipo)
  return (
    <div
      role={tono === 'error' ? 'alert' : 'status'}
      className={cn(
        'w-full min-w-0 rounded-ds-control border p-2.5 text-left sm:p-3 text-[13px] leading-relaxed',
        tono === 'info' && 'border-ds-accent/20 bg-ds-accent-subtle text-ds-accent',
        tono === 'aviso' && 'border-ds-warning/20 bg-ds-warning-bg text-ds-warning',
        tono === 'error' && 'border-ds-danger/20 bg-ds-danger-bg text-ds-danger',
      )}
    >
      <div className="flex items-start gap-2">
        <Icono
          size={19}
          className={cn('mt-0.5 shrink-0', procesando && 'animate-spin')}
          aria-hidden
        />
        <div className="min-w-0">
          <p className="font-semibold [overflow-wrap:anywhere]">{titulo}</p>
          <p className="mt-0.5 [overflow-wrap:anywhere]">{aviso.detalle ?? detalle}</p>
          {reintentar && permiteReintentar && !procesando && (
            <button
              type="button"
              className="mt-2! inline-flex! max-w-full! items-center! gap-1.5! rounded-md! bg-transparent! px-0! py-1! text-[13px]! font-semibold! text-inherit! underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={reintentar}
            >
              <RotateCcw size={15} className="shrink-0" aria-hidden />{' '}
              <span className="min-w-0 [overflow-wrap:anywhere]">{etiqueta}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
