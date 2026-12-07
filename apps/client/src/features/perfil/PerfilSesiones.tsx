import { useEffect, useState } from 'react'
import { Laptop, MonitorSmartphone } from 'lucide-react'
import { Button } from '../../shared/components/ui/Button'
import { ConfirmDialog } from '../../shared/components/ui/Dialogs'
import { Alerta } from '../../shared/components/ui/Field'
import { notify } from '../../shared/lib/toast'
import { PerfilPanel } from './PerfilPanel'
import {
  fechaPerfil,
  mensajePerfil,
  perfilApi,
  type RegionPerfil,
  type SesionPerfil,
} from './perfilApi'

function dispositivo(agente: string | null) {
  if (!agente) return 'Dispositivo sin identificar'
  const navegador = [
    [/Edg(?:A|iOS)?\//, 'Edge'],
    [/OPR\//, 'Opera'],
    [/Firefox\/|FxiOS\//, 'Firefox'],
    [/Chrome\/|CriOS\//, 'Chrome'],
    [/Safari\//, 'Safari'],
  ] as const
  const sistemas = [
    [/Android/, 'Android'],
    [/iPhone|iPad/, 'iOS'],
    [/Windows/, 'Windows'],
    [/Macintosh/, 'macOS'],
    [/Linux/, 'Linux'],
  ] as const
  const nombre = navegador.find(([patron]) => patron.test(agente))?.[1] ?? 'Navegador'
  const sistema = sistemas.find(([patron]) => patron.test(agente))?.[1]
  return sistema ? `${nombre} en ${sistema}` : nombre
}

export function PerfilSesiones({
  region,
  version,
}: {
  region: RegionPerfil
  version: string | null
}) {
  const [sesiones, setSesiones] = useState<SesionPerfil[] | null>(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [objetivo, setObjetivo] = useState<SesionPerfil | 'otras' | null>(null)
  const [revocando, setRevocando] = useState(false)
  const [errorRevocar, setErrorRevocar] = useState('')

  useEffect(() => {
    const control = new AbortController()
    perfilApi
      .sesiones(control.signal)
      .then((datos) => {
        setSesiones(datos)
        setError('')
      })
      .catch((causa: unknown) => {
        if (!control.signal.aborted) setError(mensajePerfil(causa))
      })
    return () => control.abort()
  }, [intento, version])

  function confirmar(destino: SesionPerfil | 'otras') {
    setErrorRevocar('')
    setObjetivo(destino)
  }

  async function revocar() {
    if (!objetivo || revocando) return
    setRevocando(true)
    setErrorRevocar('')
    try {
      await perfilApi.revocarSesiones(objetivo === 'otras' ? undefined : objetivo.id)
      setSesiones(
        (actuales) =>
          actuales?.filter((sesion) =>
            objetivo === 'otras' ? sesion.actual : sesion.id !== objetivo.id,
          ) ?? null,
      )
      setObjetivo(null)
      setIntento((valor) => valor + 1)
      notify.success(objetivo === 'otras' ? 'Se cerraron las demás sesiones.' : 'Sesión cerrada.')
    } catch (causa) {
      setErrorRevocar(mensajePerfil(causa))
    } finally {
      setRevocando(false)
    }
  }

  return (
    <PerfilPanel
      titulo="Sesiones activas"
      icono={MonitorSmartphone}
      descripcion="Dispositivos con acceso vigente a Apollo."
      accion={
        sesiones?.some((sesion) => !sesion.actual) && (
          <Button
            variante="ghost"
            className="h-8 px-2 text-sm text-destructive"
            onClick={() => confirmar('otras')}
          >
            Cerrar las demás sesiones
          </Button>
        )
      }
    >
      {error ? (
        <div className="grid justify-items-start gap-2">
          <Alerta>{error}</Alerta>
          <Button
            variante="outline"
            onClick={() => {
              setError('')
              setIntento((valor) => valor + 1)
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : sesiones === null ? (
        <p role="status" className="text-sm text-muted-foreground">
          Cargando sesiones…
        </p>
      ) : sesiones.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay sesiones activas registradas.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {sesiones.map((sesion) => (
            <li key={sesion.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-ds-control bg-card text-muted-foreground">
                  <Laptop aria-hidden className="size-4" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-medium text-foreground">
                      {dispositivo(sesion.agente)}
                    </span>
                    {sesion.actual && (
                      <span className="rounded-full bg-success-subtle px-2 py-0.5 text-xs font-medium text-success">
                        Sesión actual
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Última actividad ·{' '}
                    <time dateTime={sesion.ultimaActividad}>
                      {fechaPerfil(sesion.ultimaActividad, region)}
                    </time>
                  </p>
                </div>
              </div>
              {!sesion.actual && (
                <Button
                  variante="outline"
                  className="h-8 px-2 text-xs"
                  onClick={() => confirmar(sesion)}
                >
                  Cerrar sesión
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        abierto={!!objetivo}
        titulo={
          objetivo === 'otras' ? 'Cerrar las demás sesiones' : 'Cerrar sesión del dispositivo'
        }
        textoConfirmar={objetivo === 'otras' ? 'Cerrar sesiones' : 'Cerrar sesión'}
        destructiva
        cargando={revocando}
        error={errorRevocar}
        onConfirmar={() => void revocar()}
        onCerrar={() => setObjetivo(null)}
      >
        {objetivo === 'otras'
          ? 'Se cerrará el acceso de todos los demás dispositivos. Tu sesión seguirá activa.'
          : objetivo &&
            `${dispositivo(objetivo.agente)} deberá iniciar sesión de nuevo para acceder a Apollo.`}
      </ConfirmDialog>
    </PerfilPanel>
  )
}
