import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Clapperboard, FileText, Gamepad2, ListChecks, Lock, type LucideIcon } from 'lucide-react'
import type {
  ActividadCalificableDto,
  PesosNotaDto,
  RedondeoNota,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { EmptyState } from '../../../shared/components/ui/DataDisplay'
import { Modal } from '../../../shared/components/ui/Modal'
import { Alerta } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { cn } from '../../../shared/lib/cn'
import { useAvisoAlSalir } from '../../../shared/lib/navegacion'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import {
  centesimas,
  completarA100,
  decimal,
  diferenciaPesos,
  mensajeDeFallo,
  normalizarPesos,
  notaSimulada,
  pesosProporcionales,
  puntosDePeso,
  REDONDEOS,
  repartoIgual,
  valido,
} from './pesosNota'
import { materialApi } from './subidaMaterial'

const TIPOS: Record<ActividadCalificableDto['tipo'], { nombre: string; icono: LucideIcon }> = {
  VIDEO: { nombre: 'Preguntas del video', icono: Clapperboard },
  PANTALLA: { nombre: 'Preguntas de la pantalla', icono: FileText },
  JUEGO: { nombre: 'Minijuego', icono: Gamepad2 },
  EVALUACION: { nombre: 'Preguntas del banco', icono: ListChecks },
}

/** Vista previa de la nota con los pesos que se van a guardar; no guarda nada. */
function SimuladorNota({
  actividades,
  valores,
  aciertos,
  onAciertos,
  simulada,
  notaMinima,
}: {
  actividades: ActividadCalificableDto[]
  valores: Record<string, string>
  aciertos: Record<string, number>
  onAciertos: (aciertos: Record<string, number>) => void
  simulada: number | null
  notaMinima: number
}) {
  if (simulada === null) return null
  const aprueba = simulada >= notaMinima
  const todos = (correcto: boolean) =>
    onAciertos(
      Object.fromEntries(actividades.map(({ id, elementos }) => [id, correcto ? elementos : 0])),
    )
  return (
    <div className="grid gap-4">
      {/* Resultado fijo arriba: se ve siempre mientras se mueven los controles. */}
      <section
        aria-label="Resultado"
        className="sticky top-0 z-10 -mx-1 grid gap-3 rounded-ds-card border border-ds-border bg-ds-surface p-4"
      >
        <div role="status" className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-baseline gap-1">
            <span className="sr-only">Nota:</span>
            <span className="text-[32px] font-semibold leading-none tabular-nums">
              {decimal(simulada)}
            </span>
            <span className="text-ds-text-secondary">/ 20</span>
          </p>
          <span
            className={cn(
              'rounded-full px-3 py-1 text-sm font-medium',
              aprueba ? 'bg-ds-accent-subtle text-ds-active' : 'bg-ds-danger-bg text-ds-danger',
            )}
          >
            {aprueba ? 'Aprobaría' : 'No aprobaría'}
          </span>
        </div>
        <div aria-hidden className="grid gap-1">
          <div className="relative h-2 rounded-full bg-ds-secondary">
            <span
              className={cn(
                'absolute inset-y-0 left-0 rounded-full transition-[width]',
                aprueba ? 'bg-ds-accent' : 'bg-ds-danger',
              )}
              style={{ width: `${(simulada / 20) * 100}%` }}
            />
            <span
              className="absolute -inset-y-1 w-0.5 rounded-full bg-ds-text"
              style={{ left: `${(notaMinima / 20) * 100}%` }}
            />
          </div>
          <div className="relative h-4 text-xs text-ds-text-secondary">
            <span className="absolute left-0">0</span>
            <span
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${(notaMinima / 20) * 100}%` }}
            >
              Mínima {decimal(notaMinima)}
            </span>
            <span className="absolute right-0">20</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variante="outline" onClick={() => todos(true)}>
            Todo correcto
          </Button>
          <Button type="button" variante="outline" onClick={() => todos(false)}>
            Todo incorrecto
          </Button>
        </div>
      </section>

      <ul className="grid gap-2">
        {actividades.map((actividad) => {
          const { icono: Icono } = TIPOS[actividad.tipo]
          const acertadas = aciertos[actividad.id] ?? actividad.elementos
          const peso = valores[actividad.id] ?? '0'
          const maximo = (centesimas(peso) * 20) / 10000
          const suma = (maximo * acertadas) / actividad.elementos
          return (
            <li
              key={actividad.id}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-ds-control border border-ds-border px-3 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            >
              <Icono aria-hidden className="size-5 text-ds-accent" />
              <div className="min-w-0">
                <p className="truncate font-medium" title={actividad.titulo}>
                  {actividad.titulo}
                </p>
                <p className="text-xs text-ds-text-secondary">
                  {centesimas(peso)
                    ? `Peso ${decimal(centesimas(peso) / 100)} % · suma ${decimal(suma)} de ${decimal(maximo)} pts`
                    : 'Peso 0 % · no suma a la nota'}
                </p>
              </div>
              <span className="col-span-2 flex items-center gap-2 sm:col-span-1">
                <input
                  type="range"
                  aria-label={`Aciertos en «${actividad.titulo}»`}
                  min={0}
                  max={actividad.elementos}
                  value={acertadas}
                  onChange={(e) =>
                    onAciertos({ ...aciertos, [actividad.id]: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--color-ds-accent)] sm:w-28"
                />
                <span className="w-10 text-right text-sm tabular-nums">
                  {acertadas}/{actividad.elementos}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** HU-52: cuánto pesa cada actividad de la capacitación en la nota y cómo se redondea. */
export function PesosNotaPage({ cursoId }: { cursoId: string }) {
  const sesion = obtenerUsuarioSesion()
  const rol = sesion?.role
  const permitido = rol === 'SUPERVISOR' || rol === 'ADMINISTRADOR_EMPRESA'
  const [data, setData] = useState<PesosNotaDto | null>(null)
  const [error, setError] = useState('')
  const [valores, setValores] = useState<Record<string, string>>({})
  const [redondeo, setRedondeo] = useState<RedondeoNota>('DOS_DECIMALES')
  const [guardando, setGuardando] = useState(false)
  const [previa, setPrevia] = useState(false)
  // DEF-144: «Volver a pesos iguales» borra los pesos guardados; se confirma antes.
  const [confirmarIguales, setConfirmarIguales] = useState(false)
  // Lo último guardado (o propuesto al abrir): para saber si hay cambios sin guardar.
  const [base, setBase] = useState<{ valores: Record<string, string>; redondeo: RedondeoNota }>()
  // Simulador: cuántos elementos acierta cada actividad (por defecto, todos).
  const [aciertos, setAciertos] = useState<Record<string, number>>({})

  const aplicar = useCallback((datos: PesosNotaDto) => {
    // DEF-142: sin pesos guardados se muestra el reparto con el que la API calcula hoy la nota.
    const pesos = datos.pesos && !datos.error ? datos.pesos : datos.sinPesos
    const inicial = Object.fromEntries(
      datos.actividades.map(({ id }) => [id, decimal(pesos[id] ?? 0)]),
    )
    setData(datos)
    setRedondeo(datos.redondeo)
    setValores(inicial)
    setBase({ valores: inicial, redondeo: datos.redondeo })
    setAciertos(Object.fromEntries(datos.actividades.map(({ id, elementos }) => [id, elementos])))
  }, [])
  const ruta = `/api/capacitaciones/${cursoId}/pesos-nota`
  useEffect(() => {
    if (!permitido) return
    const control = new AbortController()
    materialApi<PesosNotaDto>(ruta, 'GET', undefined, control.signal)
      .then(aplicar)
      .catch((fallo: Error) => {
        if (!control.signal.aborted) setError(mensajeDeFallo(fallo))
      })
    return () => control.abort()
  }, [permitido, ruta, aplicar])

  const diferencia = useMemo(() => diferenciaPesos(valores), [valores])
  const editable = !!data?.capacitacion.editable
  const sinGuardar =
    !!base &&
    (redondeo !== base.redondeo || normalizarPesos(valores) !== normalizarPesos(base.valores))
  const simulada = useMemo(
    () => (data ? notaSimulada(data.actividades, valores, aciertos, redondeo) : null),
    [data, valores, aciertos, redondeo],
  )

  // DEF-145: avisa al salir (otra pestaña del curso, el menú, «Atrás», cerrar o recargar)
  // con cambios sin guardar.
  useAvisoAlSalir(
    sinGuardar && editable,
    'Tienes cambios sin guardar en los pesos de la nota. Si sales, se perderán. ¿Salir de todos modos?',
  )

  async function guardar(pesos: Record<string, number> | null) {
    setGuardando(true)
    try {
      aplicar(await materialApi<PesosNotaDto>(ruta, 'PUT', { pesos, redondeo }))
      notify.success(
        'Pesos guardados',
        pesos
          ? 'La nota se calculará con estos porcentajes.'
          : 'Cada pregunta y cada minijuego pesan igual.',
      )
    } catch (fallo) {
      notify.error('No se pudieron guardar los pesos', {
        message: mensajeDeFallo(fallo),
      })
    } finally {
      setGuardando(false)
    }
  }
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!editable || guardando || diferencia !== 0) return
    setPrevia(true)
  }
  async function confirmar() {
    await guardar(
      Object.fromEntries(
        Object.entries(valores).map(([id, texto]) => [id, centesimas(texto) / 100]),
      ),
    )
    setPrevia(false)
  }

  if (rol !== 'SUPERVISOR' && rol !== 'ADMINISTRADOR_EMPRESA')
    return (
      <main className="ds-app p-8">
        <Alerta>No tienes permiso para configurar la nota.</Alerta>
        <a href="/login">Iniciar sesión</a>
      </main>
    )
  return (
    <AdminLayout rol={rol} modulo="Nota de la capacitación">
      <CabeceraCapacitacion
        rol={rol}
        cursoId={cursoId}
        actual="nota"
        titulo={data?.capacitacion.titulo ?? 'Nota'}
        descripcion=""
      />
      {error && <Alerta>{error}</Alerta>}
      {!data ? (
        !error && (
          <p role="status" className="text-sm text-ds-text-secondary">
            Cargando actividades…
          </p>
        )
      ) : !data.actividades.length ? (
        <EmptyState
          titulo="Aún no hay actividades con nota"
          descripcion="Agrega preguntas al video o al banco, o minijuegos, para definir sus pesos."
        />
      ) : (
        <form onSubmit={enviar} className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section
            aria-labelledby="titulo-pesos"
            className="grid content-start gap-3 rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-5"
          >
            <h2 id="titulo-pesos" className="font-semibold">
              Peso de cada actividad
            </h2>
            {!editable && (
              <p className="flex items-center gap-2 rounded-ds-control bg-ds-secondary px-4 py-3 text-sm text-ds-text-secondary">
                <Lock className="size-4 shrink-0" aria-hidden />
                La capacitación está en revisión, aprobada o publicada: los pesos se muestran en
                modo lectura.
              </p>
            )}
            {data.error && <Alerta>{data.error} Te proponemos un reparto nuevo.</Alerta>}
            <p
              role="status"
              className={cn(
                'w-fit rounded-full px-3 py-1 text-sm font-medium',
                sinGuardar ? 'bg-ds-warning-bg text-ds-warning' : 'bg-ds-secondary',
              )}
            >
              {sinGuardar
                ? 'Cambios sin guardar'
                : data.pesos && !data.error
                  ? 'Guardado'
                  : 'Sin guardar: hoy cada pregunta y cada minijuego pesan igual'}
            </p>
            {!data.pesos && !sinGuardar && (
              <p className="text-sm text-ds-text-secondary">
                Los valores de abajo son el reparto con el que se calcula hoy la nota: cada pregunta
                y cada minijuego pesa lo mismo (un minijuego vale como una pregunta, tenga los
                elementos que tenga). Cámbialos y guarda para que cuenten.
              </p>
            )}
            {editable && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variante="outline"
                  disabled={guardando}
                  onClick={() => setValores(repartoIgual(data.actividades))}
                >
                  Repartir en partes iguales
                </Button>
                <Button
                  type="button"
                  variante="outline"
                  disabled={guardando}
                  onClick={() => setValores(pesosProporcionales(data.actividades))}
                >
                  Una pregunta, un mismo peso
                </Button>
              </div>
            )}
            <div
              aria-hidden
              className="flex h-3 overflow-hidden rounded-full bg-ds-secondary"
              title="Distribución de los pesos"
            >
              {data.actividades.map(({ id }, i) => {
                const ancho = valido(valores[id] ?? '') ? centesimas(valores[id]) / 100 : 0
                return (
                  <span
                    key={id}
                    className="h-full bg-ds-accent"
                    style={{ width: `${ancho}%`, opacity: 1 - (i % 3) * 0.28 }}
                  />
                )
              })}
            </div>
            <ul className="grid gap-2">
              {data.actividades.map((actividad) => {
                const { nombre, icono: Icono } = TIPOS[actividad.tipo]
                const texto = valores[actividad.id] ?? ''
                return (
                  // DEF-146: el nombre va en su propia línea; los controles, debajo si no caben.
                  <li
                    key={actividad.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-ds-control border border-ds-border px-3 py-2"
                  >
                    <div className="flex min-w-0 basis-full items-start gap-3 sm:basis-60 sm:flex-1">
                      <Icono aria-hidden className="mt-0.5 size-5 shrink-0 text-ds-accent" />
                      <div className="min-w-0 flex-1">
                        <label
                          htmlFor={`peso-${actividad.id}`}
                          className="block break-words font-medium"
                        >
                          {actividad.titulo}
                        </label>
                        <span className="text-sm text-ds-text-secondary">
                          {nombre} · {actividad.elementos}{' '}
                          {actividad.tipo === 'JUEGO' ? 'elementos' : 'preguntas'}
                        </span>
                      </div>
                    </div>
                    <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
                      {valido(texto) && (
                        <span className="text-sm text-ds-text-secondary">
                          vale hasta {puntosDePeso(texto)} pts
                        </span>
                      )}
                      {editable && completarA100(valores, actividad.id) !== null && (
                        <button
                          type="button"
                          aria-label={`Poner el resto en ${actividad.titulo}`}
                          title="Ajusta este peso para que todo sume 100 %"
                          disabled={guardando}
                          onClick={() =>
                            setValores({
                              ...valores,
                              [actividad.id]: completarA100(valores, actividad.id)!,
                            })
                          }
                          className="text-sm font-medium text-ds-accent underline-offset-4 hover:underline"
                        >
                          Completar a 100 %
                        </button>
                      )}
                      <span className="flex items-center gap-1">
                        <input
                          id={`peso-${actividad.id}`}
                          inputMode="decimal"
                          value={texto}
                          readOnly={!editable}
                          disabled={guardando}
                          aria-invalid={!valido(texto)}
                          // DEF-147: un solo separador decimal, la coma.
                          onChange={(e) =>
                            setValores({
                              ...valores,
                              [actividad.id]: e.target.value.replace('.', ','),
                            })
                          }
                          className={cn(claseControl, 'w-24 text-right')}
                        />
                        <span aria-hidden>%</span>
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
            <p
              role="status"
              className={cn(
                'rounded-ds-control px-4 py-3 text-sm font-medium',
                diferencia === 0 ? 'bg-ds-accent-subtle text-ds-active' : 'bg-ds-secondary',
              )}
            >
              {diferencia === null
                ? 'Cada peso debe ser un porcentaje de 0 a 100, con hasta dos decimales.'
                : diferencia === 0
                  ? 'Los pesos suman 100 %.'
                  : `Los pesos suman ${decimal((10000 - diferencia) / 100)} %: ${
                      diferencia > 0 ? 'faltan' : 'sobran'
                    } ${decimal(Math.abs(diferencia) / 100)} %.`}
            </p>
          </section>

          <aside className="grid content-start gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-5">
            <div>
              <h2 className="font-semibold">Aprobación</h2>
              <p className="text-sm text-ds-text-secondary">
                Nota mínima: {decimal(data.notaMinima)} / 20
              </p>
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-1 font-semibold">Redondeo de la nota</legend>
              {(Object.keys(REDONDEOS) as RedondeoNota[]).map((modo) => (
                <label key={modo} className="flex items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="redondeo"
                    value={modo}
                    checked={redondeo === modo}
                    disabled={!editable || guardando}
                    onChange={() => setRedondeo(modo)}
                    className="mt-1"
                  />
                  <span>
                    {REDONDEOS[modo].nombre}
                    <span className="block text-ds-text-secondary">{REDONDEOS[modo].ejemplo}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {editable && (
              <div className="grid gap-2">
                <Button type="submit" cargando={guardando} disabled={diferencia !== 0}>
                  Guardar pesos
                </Button>
                {sinGuardar && base && (
                  <Button
                    type="button"
                    variante="ghost"
                    disabled={guardando}
                    onClick={() => {
                      setValores(base.valores)
                      setRedondeo(base.redondeo)
                    }}
                  >
                    Descartar cambios
                  </Button>
                )}
                {data.pesos && (
                  <Button
                    type="button"
                    variante="outline"
                    disabled={guardando}
                    onClick={() => setConfirmarIguales(true)}
                  >
                    Volver a pesos iguales
                  </Button>
                )}
              </div>
            )}
          </aside>
          <Modal
            abierto={confirmarIguales}
            onCerrar={() => {
              if (!guardando) setConfirmarIguales(false)
            }}
            titulo="¿Volver a pesos iguales?"
            subtitulo="Se borrarán los pesos guardados y la nota se calculará con cada pregunta y cada minijuego pesando lo mismo. Esta acción no se puede deshacer."
            ancho={480}
            cierreLigero={!guardando}
            footer={
              <>
                <Button
                  type="button"
                  variante="secondary"
                  bloque
                  disabled={guardando}
                  onClick={() => setConfirmarIguales(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variante="danger"
                  bloque
                  cargando={guardando}
                  onClick={async () => {
                    await guardar(null)
                    setConfirmarIguales(false)
                  }}
                >
                  Borrar pesos
                </Button>
              </>
            }
          >
            {null}
          </Modal>
          <Modal
            abierto={previa}
            onCerrar={() => {
              if (!guardando) setPrevia(false)
            }}
            titulo="Así quedaría la nota"
            subtitulo="Prueba distintos resultados con estos pesos antes de guardarlos. Esta prueba no se guarda."
            ancho={520}
            cierreLigero={!guardando}
            footer={
              <>
                <Button
                  type="button"
                  variante="secondary"
                  bloque
                  disabled={guardando}
                  onClick={() => setPrevia(false)}
                >
                  Cancelar
                </Button>
                <Button type="button" bloque cargando={guardando} onClick={() => void confirmar()}>
                  Confirmar y guardar
                </Button>
              </>
            }
          >
            <SimuladorNota
              actividades={data.actividades}
              valores={valores}
              aciertos={aciertos}
              onAciertos={setAciertos}
              simulada={simulada}
              notaMinima={data.notaMinima}
            />
          </Modal>
        </form>
      )}
    </AdminLayout>
  )
}
