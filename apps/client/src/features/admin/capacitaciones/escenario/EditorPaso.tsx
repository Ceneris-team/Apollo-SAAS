import { Plus, Trash2 } from 'lucide-react'
import { LIMITES_ESCENARIO, type NodoEscenario, type OpcionEscenario } from '@apollo/schemas'
import { Button, IconButton } from '../../../../shared/components/ui/Button'
import { Field, Select } from '../../../../shared/components/ui/Field'
import { claseControl } from '../../../../shared/components/ui/estilos'
import { cn } from '../../../../shared/lib/cn'
import {
  ESCENARIO_MAX_OPCIONES,
  ESCENARIO_MIN_OPCIONES,
  idCampo,
  LETRAS,
  nuevaOpcion,
} from './escenarios'

/** HU-27 CA2: edición de un paso (situación, opciones y la consecuencia de cada una). */
export function EditorPaso({
  nodo,
  indice,
  numeros,
  inicial,
  soloLectura,
  error,
  onCambiar,
  onQuitar,
}: {
  nodo: NodoEscenario
  indice: number
  /** Número que se muestra para cada paso, por id. */
  numeros: Map<string, number>
  inicial: boolean
  soloLectura: boolean
  /** Error de la ruta indicada (`situacion`, `opciones.0.texto`…), solo tras intentar guardar. */
  error: (ruta: string) => string | undefined
  onCambiar: (nodo: NodoEscenario) => void
  onQuitar: () => void
}) {
  const numero = numeros.get(nodo.id) ?? indice + 1
  const base = `nodos.${indice}`
  const cambiarOpcion = (i: number, parcial: Partial<OpcionEscenario>) =>
    onCambiar({
      ...nodo,
      opciones: nodo.opciones.map((o, j) => (j === i ? { ...o, ...parcial } : o)),
    })
  const errorPaso = error(base) ?? error(`${base}.opciones`)

  return (
    <section
      aria-labelledby={`paso-${nodo.id}`}
      id={idCampo(base)}
      tabIndex={-1}
      className="flex flex-col gap-4 rounded-ds-card bg-ds-surface p-6 outline-none"
    >
      <header className="flex items-center justify-between gap-3">
        <h3 id={`paso-${nodo.id}`} className="flex items-center gap-2 text-[15px] font-semibold">
          Paso {numero}
          {inicial && (
            <span className="rounded-ds-pill bg-ds-accent-subtle px-2.5 py-0.5 text-[12px] font-medium text-ds-accent">
              Inicio
            </span>
          )}
        </h3>
        {!inicial && !soloLectura && (
          <IconButton etiqueta={`Quitar el paso ${numero}`} tamano="sm" onClick={onQuitar}>
            <Trash2 />
          </IconButton>
        )}
      </header>
      {errorPaso && <p className="text-[13px] text-ds-danger">{errorPaso}</p>}

      <Field id={idCampo(`${base}.situacion`)} label="Situación" error={error(`${base}.situacion`)}>
        <textarea
          id={idCampo(`${base}.situacion`)}
          className={cn(claseControl, 'h-auto min-h-[88px] resize-y py-2.5')}
          value={nodo.situacion}
          maxLength={LIMITES_ESCENARIO.situacion}
          readOnly={soloLectura}
          placeholder="Ej. Estás reponiendo envases en el almacén y notas un charco que sale de un bidón de ácido."
          onChange={(e) => onCambiar({ ...nodo, situacion: e.target.value })}
        />
      </Field>

      <ol className="flex flex-col gap-3" aria-label={`Opciones del paso ${numero}`}>
        {nodo.opciones.map((opcion, i) => {
          const ruta = `${base}.opciones.${i}`
          return (
            <li
              key={opcion.id}
              className="flex flex-col gap-3 rounded-ds-control border border-ds-border p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-ds-text">Opción {LETRAS[i]}</p>
                {!soloLectura && (
                  <IconButton
                    etiqueta={`Quitar la opción ${LETRAS[i]} del paso ${numero}`}
                    tamano="sm"
                    disabled={nodo.opciones.length <= ESCENARIO_MIN_OPCIONES}
                    onClick={() =>
                      onCambiar({ ...nodo, opciones: nodo.opciones.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 />
                  </IconButton>
                )}
              </div>
              <Field
                id={idCampo(`${ruta}.texto`)}
                label="Lo que haría"
                error={error(`${ruta}.texto`)}
              >
                <input
                  id={idCampo(`${ruta}.texto`)}
                  className={claseControl}
                  value={opcion.texto}
                  maxLength={LIMITES_ESCENARIO.opcion}
                  readOnly={soloLectura}
                  placeholder="Ej. Aíslo la zona y aviso a mi supervisor."
                  onChange={(e) => cambiarOpcion(i, { texto: e.target.value })}
                />
              </Field>
              <Field
                id={idCampo(`${ruta}.consecuencia`)}
                label="Consecuencia"
                error={error(`${ruta}.consecuencia`)}
              >
                <textarea
                  id={idCampo(`${ruta}.consecuencia`)}
                  className={cn(claseControl, 'h-auto min-h-[64px] resize-y py-2.5')}
                  value={opcion.consecuencia}
                  maxLength={LIMITES_ESCENARIO.consecuencia}
                  readOnly={soloLectura}
                  placeholder="Qué ocurre como resultado de esta decisión."
                  onChange={(e) => cambiarOpcion(i, { consecuencia: e.target.value })}
                />
              </Field>
              <Field
                id={idCampo(`${ruta}.siguienteNodoId`)}
                label="Después"
                error={error(`${ruta}.siguienteNodoId`)}
              >
                <Select
                  id={idCampo(`${ruta}.siguienteNodoId`)}
                  value={opcion.siguienteNodoId ?? ''}
                  disabled={soloLectura}
                  onChange={(e) => cambiarOpcion(i, { siguienteNodoId: e.target.value || null })}
                >
                  <option value="">Termina el escenario</option>
                  {[...numeros]
                    .filter(([id]) => id !== nodo.id)
                    .map(([id, n]) => (
                      <option key={id} value={id}>
                        Continúa en el paso {n}
                      </option>
                    ))}
                </Select>
              </Field>
            </li>
          )
        })}
      </ol>
      {!soloLectura && (
        <div>
          <Button
            variante="ghost"
            disabled={nodo.opciones.length >= ESCENARIO_MAX_OPCIONES}
            onClick={() => onCambiar({ ...nodo, opciones: [...nodo.opciones, nuevaOpcion(nodo)] })}
          >
            <Plus aria-hidden />
            Agregar opción
          </Button>
        </div>
      )}
    </section>
  )
}
