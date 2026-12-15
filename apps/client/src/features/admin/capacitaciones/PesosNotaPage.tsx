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
import { Alerta } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { cn } from '../../../shared/lib/cn'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import {
  centesimas,
  diferenciaPesos,
  decimal,
  pesosProporcionales,
  REDONDEOS,
  valido,
} from './pesosNota'
import { materialApi } from './subidaMaterial'

const TIPOS: Record<ActividadCalificableDto['tipo'], { nombre: string; icono: LucideIcon }> = {
  VIDEO: { nombre: 'Preguntas del video', icono: Clapperboard },
  PANTALLA: { nombre: 'Preguntas de la pantalla', icono: FileText },
  JUEGO: { nombre: 'Minijuego', icono: Gamepad2 },
  EVALUACION: { nombre: 'Preguntas del banco', icono: ListChecks },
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

  const aplicar = useCallback((datos: PesosNotaDto) => {
    setData(datos)
    setRedondeo(datos.redondeo)
    setValores(
      datos.pesos && !datos.error
        ? Object.fromEntries(datos.actividades.map(({ id }) => [id, String(datos.pesos![id])]))
        : pesosProporcionales(datos.actividades),
    )
  }, [])
  const ruta = `/api/capacitaciones/${cursoId}/pesos-nota`
  useEffect(() => {
    if (!permitido) return
    const control = new AbortController()
    materialApi<PesosNotaDto>(ruta, 'GET', undefined, control.signal)
      .then(aplicar)
      .catch((fallo: Error) => {
        if (!control.signal.aborted) setError(fallo.message)
      })
    return () => control.abort()
  }, [permitido, ruta, aplicar])

  const diferencia = useMemo(() => diferenciaPesos(valores), [valores])
  const editable = !!data?.capacitacion.editable

  async function guardar(pesos: Record<string, number> | null) {
    setGuardando(true)
    try {
      aplicar(await materialApi<PesosNotaDto>(ruta, 'PUT', { pesos, redondeo }))
      notify.success(
        'Pesos guardados',
        pesos ? 'La nota se calculará con estos porcentajes.' : 'Todas las preguntas pesan igual.',
      )
    } catch (fallo) {
      notify.error('No se pudieron guardar los pesos', {
        message: fallo instanceof Error ? fallo.message : undefined,
      })
    } finally {
      setGuardando(false)
    }
  }
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!editable || guardando || diferencia !== 0) return
    void guardar(
      Object.fromEntries(
        Object.entries(valores).map(([id, texto]) => [id, centesimas(texto) / 100]),
      ),
    )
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
        descripcion="Define cuánto pesa cada actividad en la nota de 0 a 20. Los pesos deben sumar 100 %; el trabajador aprueba si su nota alcanza la mínima."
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
            {!data.pesos && (
              <p className="text-sm text-ds-text-secondary">
                Aún no hay pesos guardados: hoy todas las preguntas y elementos de los juegos pesan
                igual. Abajo te proponemos ese mismo reparto.
              </p>
            )}
            <ul className="grid gap-2">
              {data.actividades.map((actividad) => {
                const { nombre, icono: Icono } = TIPOS[actividad.tipo]
                const texto = valores[actividad.id] ?? ''
                return (
                  <li
                    key={actividad.id}
                    className="flex flex-wrap items-center gap-3 rounded-ds-control border border-ds-border px-3 py-2"
                  >
                    <Icono aria-hidden className="size-5 shrink-0 text-ds-accent" />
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
                    <span className="flex items-center gap-1">
                      <input
                        id={`peso-${actividad.id}`}
                        inputMode="decimal"
                        value={texto}
                        readOnly={!editable}
                        disabled={guardando}
                        aria-invalid={!valido(texto)}
                        onChange={(e) => setValores({ ...valores, [actividad.id]: e.target.value })}
                        className={cn(claseControl, 'w-24 text-right')}
                      />
                      <span aria-hidden>%</span>
                    </span>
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
                {data.pesos && (
                  <Button
                    type="button"
                    variante="outline"
                    disabled={guardando}
                    onClick={() => void guardar(null)}
                  >
                    Volver a pesos iguales
                  </Button>
                )}
              </div>
            )}
          </aside>
        </form>
      )}
    </AdminLayout>
  )
}
