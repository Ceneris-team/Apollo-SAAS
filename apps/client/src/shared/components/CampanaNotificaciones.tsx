import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRightLeft,
  Bell,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  IdCard,
  MessageSquareWarning,
  TriangleAlert,
} from 'lucide-react'
import type { NotificacionesDto, TipoNotificacion } from '@apollo/shared/src/dtos/limites.dto'
import { apiFetch, obtenerUsuarioSesion } from '../lib/sesion'
import { navegarEnAplicacion } from '../lib/navegacion'
import { cn } from '../lib/cn'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/base/dropdown-menu'

/** Icono y color por tipo de aviso (HU-03 límites, HU-16 cambio de puesto, HU-57 certificado). */
const ICONO: Record<TipoNotificacion, { Icono: typeof Bell; color: string }> = {
  LIMITE_CERCANO: { Icono: TriangleAlert, color: 'text-ds-warning' },
  LIMITE_ALCANZADO: { Icono: CircleAlert, color: 'text-ds-danger' },
  LIMITE_BLOQUEO: { Icono: CircleAlert, color: 'text-ds-danger' },
  CAMBIO_PUESTO: { Icono: ArrowRightLeft, color: 'text-ds-accent' },
  CERTIFICADO_SIN_DOCUMENTO: { Icono: IdCard, color: 'text-ds-warning' },
  CERTIFICADO_LIBERADO: { Icono: CheckCircle2, color: 'text-ds-active' },
  CAPACITACION_EN_REVISION: { Icono: ClipboardCheck, color: 'text-ds-warning' },
  CAPACITACION_OBSERVADA: { Icono: MessageSquareWarning, color: 'text-ds-warning' },
  CAPACITACION_PUBLICADA: { Icono: CheckCircle2, color: 'text-ds-active' },
}

/** HU-12: los avisos de revisión llevan a la configuración de la capacitación. */
function destino(tipo: TipoNotificacion, capacitacionId?: string | null) {
  const rol = obtenerUsuarioSesion()?.role
  if (rol === 'TRABAJADOR' && tipo === 'CERTIFICADO_LIBERADO') return '/trabajador/progreso'
  if (!capacitacionId) return null
  const espacio =
    rol === 'ADMINISTRADOR_EMPRESA' ? 'admin' : rol === 'SUPERVISOR' ? 'supervisor' : null
  return espacio ? `/${espacio}/capacitaciones/${capacitacionId}/revision` : null
}

/** Cada cuánto se revisan avisos nuevos mientras la pestaña está visible. */
const INTERVALO_MS = 60_000

async function pedir(url: string, method: 'GET' | 'PATCH' = 'GET') {
  const r = await apiFetch(url, { method })
  if (!r.ok) throw new Error('No se pudieron cargar las notificaciones')
  return (await r.json()) as NotificacionesDto
}

const hace = (iso: string) => {
  const minutos = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutos < 1) return 'Ahora'
  if (minutos < 60) return `Hace ${minutos} min`
  const horas = Math.round(minutos / 60)
  if (horas < 24) return `Hace ${horas} h`
  return new Date(iso).toLocaleDateString('es-PE', { dateStyle: 'medium' })
}

/**
 * HU-03: avisos dentro del sistema (80 % y 100 % de los límites del plan) para
 * administradores y supervisores; HU-16: avisos de cambio de puesto, también
 * para trabajadores. Al abrir el panel se revisan; cada aviso se marca como
 * leído al seleccionarlo, o todos a la vez.
 */
/** `tactil`: área de 44 × 44 px para las vistas pensadas para el celular (DEF-23). */
export function CampanaNotificaciones({ tactil = false }: { tactil?: boolean }) {
  const [datos, setDatos] = useState<NotificacionesDto | null>(null)
  const [error, setError] = useState(false)

  const cargar = useCallback(async () => {
    try {
      setDatos(await pedir('/api/notificaciones'))
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  useEffect(() => {
    void cargar()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargar()
    }, INTERVALO_MS)
    return () => window.clearInterval(id)
  }, [cargar])

  const marcar = async (url: string) => {
    try {
      setDatos(await pedir(url, 'PATCH'))
    } catch {
      setError(true)
    }
  }

  const noLeidas = datos?.noLeidas ?? 0
  const etiqueta = noLeidas > 0 ? `Notificaciones: ${noLeidas} sin leer` : 'Notificaciones'

  return (
    <DropdownMenu onOpenChange={(abierto) => abierto && void cargar()}>
      <DropdownMenuTrigger
        aria-label={etiqueta}
        className={cn(
          // v2: botón circular blanco sobre el lienzo; 44 px en todas las vistas.
          'relative grid size-11 place-items-center rounded-full bg-ds-surface',
          tactil && 'size-11',
          'text-ds-text hover:bg-ds-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=open]:bg-ds-secondary',
        )}
      >
        <Bell aria-hidden className="size-[19px]" />
        {noLeidas > 0 && (
          <span
            aria-hidden
            className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-ds-danger px-1 text-[10px] font-semibold leading-[18px] text-white"
          >
            {noLeidas > 9 ? '9+' : noLeidas}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(360px,calc(100vw-32px))] p-0">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <DropdownMenuLabel className="p-0 text-[13px]">Notificaciones</DropdownMenuLabel>
          {noLeidas > 0 && (
            <button
              type="button"
              className="text-[12px] text-ds-accent hover:underline"
              onClick={() => void marcar('/api/notificaciones/leidas')}
            >
              Marcar todas como leídas
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-[360px] overflow-y-auto py-1">
          {error && !datos ? (
            <p className="px-3 py-6 text-center text-[13px] text-ds-text-secondary">
              No se pudieron cargar las notificaciones.
            </p>
          ) : !datos ? (
            <p className="px-3 py-6 text-center text-[13px] text-ds-text-secondary">Cargando…</p>
          ) : datos.items.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13px] text-ds-text-secondary">
              No tienes notificaciones.
            </p>
          ) : (
            datos.items.map((n) => {
              const { Icono, color } = ICONO[n.tipo]
              return (
                <DropdownMenuItem
                  key={n.id}
                  className={cn(
                    'mx-1 flex cursor-pointer items-start gap-2.5 rounded-ds-control px-2 py-2',
                    !n.leida && 'bg-ds-accent-subtle/60',
                  )}
                  // Mantiene el panel abierto para seguir leyendo.
                  onSelect={(e) => {
                    const ir = destino(n.tipo, n.capacitacionId)
                    if (ir) {
                      if (!n.leida)
                        void apiFetch(`/api/notificaciones/${n.id}/leida`, { method: 'PATCH' })
                      navegarEnAplicacion(ir)
                      return
                    }
                    e.preventDefault()
                    if (!n.leida) void marcar(`/api/notificaciones/${n.id}/leida`)
                  }}
                >
                  <Icono aria-hidden className={cn('mt-0.5 size-4 shrink-0', color)} />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        'block text-[13px] leading-snug text-ds-text',
                        !n.leida && 'font-semibold',
                      )}
                    >
                      {n.titulo}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ds-text-secondary">
                      {n.mensaje}
                    </span>
                    <span className="mt-1 block text-[11px] text-ds-text-secondary">
                      {hace(n.creadaEn)}
                      {!n.leida && <span className="sr-only"> · sin leer</span>}
                    </span>
                  </span>
                  {!n.leida && (
                    <span
                      aria-hidden
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-ds-accent"
                    />
                  )}
                </DropdownMenuItem>
              )
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
