import { useEffect, useState } from 'react'
import { Gamepad2, Presentation, Video } from 'lucide-react'
import type {
  CapsulasDeMiCapacitacionDto,
  MiCapacitacionDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { Modal } from '../../shared/components/ui/Modal'
import { Alerta } from '../../shared/components/ui/Field'
import { apiFetch } from '../../shared/lib/sesion'

const rutaVisorTrabajador = (cursoId: string, capsulaId: string) =>
  `/trabajador/capacitaciones/${cursoId}/capsulas/${capsulaId}/diapositivas`

const ICONO = { VIDEO: Video, DIAPOSITIVAS: Presentation, JUEGO: Gamepad2 } as const

/**
 * Recorrido y acceso a las cápsulas que ya tienen reproductor.
 */
export function CapsulasCapacitacionModal({
  capacitacion,
  onCerrar,
}: {
  capacitacion: MiCapacitacionDto | null
  onCerrar: () => void
}) {
  const id = capacitacion?.id
  const [datos, setDatos] = useState<CapsulasDeMiCapacitacionDto | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    let activo = true
    setDatos(null)
    setError('')
    void (async () => {
      try {
        const r = await apiFetch(`/api/mis-capacitaciones/${id}/capsulas`)
        const cuerpo = await r.json().catch(() => null)
        if (!activo) return
        if (!r.ok) throw new Error(cuerpo?.message || 'No se pudo abrir la capacitación.')
        setDatos(cuerpo as CapsulasDeMiCapacitacionDto)
      } catch (e) {
        if (activo) setError(e instanceof Error ? e.message : 'No se pudo abrir la capacitación.')
      }
    })()
    return () => {
      activo = false
    }
  }, [id])

  return (
    <Modal
      abierto={!!capacitacion}
      onCerrar={onCerrar}
      titulo={capacitacion?.titulo ?? ''}
      subtitulo="Recorrido de la capacitación"
    >
      {error ? (
        <Alerta>{error}</Alerta>
      ) : !datos ? (
        <p role="status" className="py-6 text-center text-sm text-ds-text-secondary">
          Cargando el recorrido…
        </p>
      ) : datos.capsulas.length === 0 ? (
        <p className="py-6 text-center text-sm text-ds-text-secondary">
          Esta capacitación todavía no tiene cápsulas.
        </p>
      ) : (
        <ol className="space-y-2">
          {datos.capsulas.map((k, i) => {
            const Icono = ICONO[k.tipo]
            return (
              <li
                key={k.id}
                className="flex items-center gap-3 rounded-ds-control border border-ds-border p-3"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ds-secondary text-[13px] font-semibold tabular-nums">
                  {i + 1}
                </span>
                <Icono className="size-4 shrink-0 text-ds-text-secondary" aria-hidden />
                <span className="min-w-0 flex-1 break-words text-sm text-ds-text">{k.titulo}</span>
                {k.tipo === 'DIAPOSITIVAS' ? (
                  <a
                    className="inline-flex h-11 shrink-0 items-center rounded-ds-control px-3 text-[13px] font-medium text-ds-accent hover:underline"
                    href={rutaVisorTrabajador(datos.id, k.id)}
                  >
                    Ver diapositivas
                  </a>
                ) : k.tipo === 'JUEGO' ? (
                  <a
                    className="inline-flex h-11 shrink-0 items-center px-3 text-[13px] font-medium text-ds-accent hover:underline"
                    href={`/trabajador/capacitaciones/${datos.id}/capsulas/${k.id}/juego`}
                  >
                    Abrir juego
                  </a>
                ) : (
                  <span className="shrink-0 text-[12px] text-ds-text-secondary">Pronto</span>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </Modal>
  )
}
