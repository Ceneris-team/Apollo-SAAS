import { FileCheck2, RotateCcw } from 'lucide-react'
import type { TrabajoPropuestaIaDto } from '@apollo/shared/src/dtos/propuesta-ia.dto'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { abrirEnAplicacion } from '../../../shared/lib/navegacion'
import { cn } from '../../../shared/lib/cn'
import { useState } from 'react'

const avance = {
  EN_COLA: { titulo: 'En cola', progreso: 10 },
  VALIDANDO: { titulo: 'Validando el contenido con Zod', progreso: 35 },
  REINTENTANDO: { titulo: 'Reintentando la validación', progreso: 65 },
  GUARDANDO: { titulo: 'Guardando el borrador', progreso: 85 },
  COMPLETO: { titulo: 'Validación aprobada · Borrador creado', progreso: 100 },
  FALLIDO: { titulo: 'La propuesta no se pudo crear', progreso: 100 },
} as const

export function SeguimientoPropuestaIa({
  trabajo,
  fallo,
  recuperar,
  consultando,
  corregir,
  corrigiendo,
  bloqueada,
}: {
  trabajo?: TrabajoPropuestaIaDto
  fallo?: string
  recuperar: () => void
  consultando: boolean
  corregir: (instrucciones: string) => void
  corrigiendo: boolean
  bloqueada: boolean
}) {
  const [instrucciones, setInstrucciones] = useState('')
  const paso = trabajo?.paso ?? 'EN_COLA'
  const { titulo, progreso } = avance[paso]
  const validacionRechazada = paso === 'FALLIDO'
  const etapas = [
    { nombre: 'Encolada', alcanzada: true },
    { nombre: 'Validación Zod', alcanzada: paso !== 'EN_COLA' },
    ...(trabajo?.informe.length ? [{ nombre: 'Segundo intento', alcanzada: true }] : []),
    { nombre: 'Guardado', alcanzada: paso === 'GUARDANDO' || paso === 'COMPLETO' },
  ]
  return (
    <section
      className="space-y-4 rounded-ds-card border border-ds-border bg-ds-surface p-5"
      aria-label="Validación de la propuesta"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <FileCheck2 size={18} aria-hidden /> Validación de la propuesta
        </h2>
        <span role="status" className="text-sm font-medium">
          {titulo}
        </span>
      </div>
      <progress
        aria-label="Avance de la validación"
        value={progreso}
        max={100}
        className={cn('h-2 w-full accent-ds-accent', paso === 'FALLIDO' && 'accent-ds-danger')}
      />
      <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Etapas del trabajo">
        {etapas.map(({ nombre, alcanzada }) => (
          <li
            key={nombre}
            className={alcanzada ? 'font-semibold text-ds-text' : 'text-ds-text-secondary'}
          >
            {nombre}
          </li>
        ))}
      </ol>
      {fallo && (
        <div className="grid justify-items-start gap-2">
          <Alerta>{fallo}</Alerta>
          <Button variante="outline" cargando={consultando} onClick={recuperar}>
            <RotateCcw /> Reintentar consulta
          </Button>
        </div>
      )}
      {trabajo?.mensaje && <p className="text-sm text-ds-text-secondary">{trabajo.mensaje}</p>}
      {validacionRechazada && (
        <p className="text-sm text-ds-danger">No se creó un borrador con esta propuesta.</p>
      )}
      {trabajo?.informe.length ? (
        <div className="space-y-3">
          <h3 className="font-medium">Informe de validación</h3>
          {trabajo.informe.map(({ intento, errores }) => (
            <div key={intento} className="rounded-ds-control border border-ds-border p-3">
              <p className="text-sm font-semibold">Intento {intento}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                {errores.map(({ ruta, mensaje }, i) => (
                  <li key={i} className="break-words">
                    <code className="text-xs">{ruta}</code> · {mensaje}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      {trabajo?.cursoId && (
        <Button variante="outline" asChild>
          <a
            href={`/admin/capacitaciones/${trabajo.cursoId}/recorrido`}
            onClick={abrirEnAplicacion}
          >
            Abrir recorrido del borrador
          </a>
        </Button>
      )}
      {validacionRechazada && trabajo?.json && (
        <div className="space-y-3">
          <details className="rounded-ds-control border border-ds-border p-3">
            <summary className="cursor-pointer font-medium">Ver JSON generado</summary>
            <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-ds-control bg-ds-secondary p-3 text-sm">
              {trabajo.json}
            </pre>
          </details>
          {trabajo.origen === 'IA' && (
            <div className="space-y-2">
              <label htmlFor="corregir-propuesta-ia" className="text-sm font-medium">
                Instrucciones adicionales para la IA (opcional)
              </label>
              <textarea
                id="corregir-propuesta-ia"
                value={instrucciones}
                onChange={(e) => setInstrucciones(e.target.value)}
                maxLength={1000}
                disabled={corrigiendo || bloqueada}
                className="block w-full rounded-ds-control border border-ds-border bg-ds-surface p-3 text-sm"
                rows={3}
              />
              <Button
                variante="outline"
                cargando={corrigiendo}
                disabled={corrigiendo || bloqueada}
                onClick={() => corregir(instrucciones.trim())}
              >
                Corregir con IA
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
