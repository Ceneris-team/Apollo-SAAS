import { useEffect, useState } from 'react'
import { ArrowRight, History, Users } from 'lucide-react'
import type { UsuarioListadoDto } from '@apollo/shared/src/dtos/usuario.dto'
import type { HistorialPuestoDto } from '@apollo/shared/src/dtos/cambio-puesto.dto'
import { Modal } from '../../../shared/components/ui/Modal'
import { Alerta } from '../../../shared/components/ui/Field'
import { historialPuesto } from './usuariosApi'

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' })

const lugar = (l: { sede: string | null; area: string | null; puesto: string | null }) =>
  l.puesto ? [l.puesto, l.area, l.sede].filter(Boolean).join(' · ') : 'Sin puesto'

/** HU-16: cambios de sede, área y puesto de un usuario, del más reciente al más antiguo. */
export function HistorialPuestoModal({
  usuario,
  onCerrar,
}: {
  usuario: UsuarioListadoDto
  onCerrar: () => void
}) {
  const [filas, setFilas] = useState<HistorialPuestoDto[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true
    historialPuesto(usuario.id)
      .then((r) => activo && setFilas(r))
      .catch((e) => activo && setError(e instanceof Error ? e.message : 'No se pudo cargar.'))
    return () => {
      activo = false
    }
  }, [usuario.id])

  return (
    <Modal
      abierto
      titulo="Historial de puestos"
      subtitulo={`${usuario.nombres} ${usuario.apellidos}`}
      onCerrar={onCerrar}
    >
      <div className="pb-5">
        {error ? (
          <Alerta>{error}</Alerta>
        ) : !filas ? (
          <p className="text-[13px] text-ds-text-secondary">Cargando historial…</p>
        ) : filas.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <History aria-hidden className="size-6 text-ds-text-secondary" />
            <p className="mt-2 text-[13px] text-ds-text">Aún no tiene cambios de puesto.</p>
            <p className="text-[12px] text-ds-text-secondary">
              Hoy está en{' '}
              {lugar({
                sede: usuario.sede?.nombre ?? null,
                area: usuario.area?.nombre ?? null,
                puesto: usuario.puesto?.nombre ?? null,
              })}
              .
            </p>
          </div>
        ) : (
          <ol className="flex flex-col gap-3 border-l border-ds-border pl-4">
            {filas.map((h) => (
              <li key={h.id} className="relative">
                <span
                  aria-hidden
                  className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-ds-surface bg-ds-accent"
                />
                <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-ds-text">
                  <span className="text-ds-text-secondary">{lugar(h.anterior)}</span>
                  <ArrowRight aria-label="pasó a" className="size-3.5 text-ds-text-secondary" />
                  <span className="font-medium">{lugar(h.nuevo)}</span>
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ds-text-secondary">
                  {fechaHora(h.realizadoEn)} · por {h.realizadoPor}
                  {h.masivo && (
                    <span className="inline-flex items-center gap-1 rounded-[5px] bg-ds-input px-1.5 py-0.5 text-[11px]">
                      <Users aria-hidden className="size-3" />
                      Cambio masivo
                    </span>
                  )}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Modal>
  )
}
