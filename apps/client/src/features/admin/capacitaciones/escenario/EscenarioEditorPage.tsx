import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Eye, Lock, PenLine, Plus, Save } from 'lucide-react'
import type { Escenario as EscenarioJuego } from '@apollo/schemas'
import type { EscenarioCapsulaDto } from '@apollo/shared/src/dtos/capsula.dto'
import { AdminLayout } from '../../../../shared/components/layout/AdminLayout'
import { Button } from '../../../../shared/components/ui/Button'
import { EmptyState } from '../../../../shared/components/ui/DataDisplay'
import { ConfirmDialog } from '../../../../shared/components/ui/Dialogs'
import { Alerta } from '../../../../shared/components/ui/Field'
import { obtenerUsuarioSesion } from '../../../../shared/lib/sesion'
import { notify } from '../../../../shared/lib/toast'
import { Escenario } from '../../../player/juegos/escenario/Escenario'
import { CabeceraCapacitacion } from '../CabeceraCapacitacion'
import { rutaBase } from '../capsulas'
import { EditorPaso } from './EditorPaso'
import {
  ErrorApi,
  ESCENARIO_MAX_NODOS,
  erroresPorRuta,
  escenarioApi,
  escenarioEnBlanco,
  idCampo,
  nuevoNodo,
  ordenarPasos,
  quitarNodo,
} from './escenarios'
import { PanelGenerar, type PedidoGenerar } from './PanelGenerar'

type Rol = 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'
const mensaje = (e: unknown, alterno: string) => (e instanceof Error ? e.message : alterno)
const iguales = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * HU-27: escenario de decisión de una cápsula de juego. Se genera con IA (CA1), se edita
 * paso por paso y, al guardar, la vista previa muestra la versión guardada (CA2).
 */
export function EscenarioEditorPage({
  cursoId,
  capsulaId,
}: {
  cursoId: string
  capsulaId: string
}) {
  const sesion = obtenerUsuarioSesion()
  const rol = sesion?.role as Rol | undefined
  const permitido = rol === 'SUPERVISOR' || rol === 'ADMINISTRADOR_EMPRESA'
  const [data, setData] = useState<EscenarioCapsulaDto | null>(null)
  const [borrador, setBorrador] = useState<EscenarioJuego | null>(null)
  const [error, setError] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [erroresServidor, setErroresServidor] = useState<Map<string, string>>(new Map())
  const [guardando, setGuardando] = useState(false)
  const [generando, setGenerando] = useState(false)
  const [reemplazar, setReemplazar] = useState<PedidoGenerar | null>(null)

  const aplicar = useCallback((r: EscenarioCapsulaDto) => {
    const ordenado = r.escenario ? ordenarPasos(r.escenario) : null
    setData({ ...r, escenario: ordenado })
    setBorrador(ordenado)
    setEnviado(false)
    setErroresServidor(new Map())
  }, [])
  const cargar = useCallback(async () => {
    try {
      setError('')
      aplicar(await escenarioApi<EscenarioCapsulaDto>(cursoId, capsulaId))
    } catch (e) {
      setError(mensaje(e, 'No se pudo cargar el escenario.'))
    }
  }, [cursoId, capsulaId, aplicar])
  useEffect(() => {
    if (permitido) void cargar()
  }, [permitido, cargar])

  const editable = !!data?.capacitacion.editable
  const cambios = !!borrador && !iguales(borrador, data?.escenario)
  const errores = useMemo(() => (borrador ? erroresPorRuta(borrador) : new Map()), [borrador])
  const numeros = useMemo(
    () => new Map(borrador?.nodos.map((n, i) => [n.id, i + 1]) ?? []),
    [borrador],
  )
  const errorDe = (ruta: string) =>
    enviado ? (errores.get(ruta) ?? erroresServidor.get(ruta)) : undefined

  // Avisa antes de salir con cambios sin guardar.
  useEffect(() => {
    if (!cambios) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [cambios])

  async function conflicto(e: unknown, alterno: string) {
    if (e instanceof ErrorApi && e.status === 409) {
      await cargar()
      notify.error('El escenario cambió', {
        message:
          'Se modificó en otra pestaña o la capacitación ya no es editable. Cargamos la versión más reciente.',
      })
      return true
    }
    setError(mensaje(e, alterno))
    return false
  }

  async function guardar() {
    if (!borrador || !data) return
    setEnviado(true)
    setError('')
    const [primero] = errores.keys()
    if (primero !== undefined) {
      document.getElementById(idCampo(primero))?.focus()
      if (!/^nodos\.\d+/.test(primero)) setError('Revisa el escenario: ' + errores.get(primero))
      return
    }
    setGuardando(true)
    try {
      aplicar(
        await escenarioApi<EscenarioCapsulaDto>(cursoId, capsulaId, '', 'PUT', {
          escenario: borrador,
          actualizadoEn: data.capsula.actualizadoEn,
        }),
      )
      notify.success('Escenario guardado', 'La vista previa ya muestra los cambios.')
    } catch (e) {
      const datos = e instanceof ErrorApi ? (e.datos as { errores?: unknown }) : null
      if (Array.isArray(datos?.errores)) {
        setErroresServidor(
          new Map(
            (datos.errores as { ruta: string; mensaje: string }[]).map((x) => [x.ruta, x.mensaje]),
          ),
        )
      }
      await conflicto(e, 'No se pudo guardar el escenario.')
    } finally {
      setGuardando(false)
    }
  }

  async function generar(pedido: PedidoGenerar) {
    if (!data) return
    setReemplazar(null)
    setGenerando(true)
    setError('')
    try {
      aplicar(
        await escenarioApi<EscenarioCapsulaDto>(cursoId, capsulaId, '/generar', 'POST', {
          ...pedido,
          actualizadoEn: data.capsula.actualizadoEn,
        }),
      )
      notify.success('Escenario generado', 'Revísalo y edita lo que necesites.')
    } catch (e) {
      await conflicto(e, 'No se pudo generar el escenario.')
    } finally {
      setGenerando(false)
    }
  }

  if (!permitido || !rol)
    return (
      <main className="ds-app p-8">
        <Alerta>No tienes permiso para editar escenarios.</Alerta>
        <a href="/login">Iniciar sesión</a>
      </main>
    )
  const volver = `${rutaBase(rol, cursoId)}/capsulas`

  return (
    <AdminLayout rol={rol} modulo="Escenario de decisión">
      <CabeceraCapacitacion
        rol={rol}
        cursoId={cursoId}
        actual="capsulas"
        titulo={data?.capacitacion.titulo ?? 'Escenario'}
        acciones={
          <Button variante="secondary" asChild>
            <a href={volver}>
              <ArrowLeft aria-hidden />
              Volver a cápsulas
            </a>
          </Button>
        }
        descripcion={
          data ? (
            <>
              <span className="font-semibold text-ds-text">{data.capsula.titulo}</span> · Escenario
              de decisión: una situación con opciones y la consecuencia de cada una, para entrenar
              el criterio del trabajador.
            </>
          ) : (
            'Escenario de decisión'
          )
        }
      />
      {error && <Alerta>{error}</Alerta>}
      {!data ? (
        !error && (
          <p role="status" className="text-sm text-ds-text-secondary">
            Cargando escenario…
          </p>
        )
      ) : (
        <>
          {!editable && (
            <p className="flex items-center gap-2 rounded-ds-control bg-ds-secondary px-4 py-3 text-sm text-ds-text-secondary">
              <Lock className="size-4 shrink-0" aria-hidden />
              La capacitación está en revisión o aprobada: el escenario se muestra en modo lectura.
            </p>
          )}
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
            <div className="flex min-w-0 flex-col gap-5">
              {editable && (
                <PanelGenerar
                  disponible={data.iaDisponible}
                  generando={generando}
                  deshabilitado={guardando}
                  onGenerar={(p) => (data.escenario || borrador ? setReemplazar(p) : generar(p))}
                />
              )}

              {!borrador ? (
                <div className="rounded-ds-card bg-ds-surface">
                  <EmptyState
                    icono={<PenLine />}
                    titulo="Todavía no hay escenario"
                    descripcion="Genéralo con IA o escríbelo tú mismo, paso por paso."
                    accion={
                      editable && (
                        <Button
                          variante="secondary"
                          onClick={() => setBorrador(escenarioEnBlanco())}
                        >
                          <PenLine aria-hidden />
                          Escribir a mano
                        </Button>
                      )
                    }
                  />
                </div>
              ) : (
                <>
                  {borrador.nodos.map((nodo, i) => (
                    <EditorPaso
                      key={nodo.id}
                      nodo={nodo}
                      indice={i}
                      numeros={numeros}
                      inicial={nodo.id === borrador.nodoInicialId}
                      soloLectura={!editable || generando}
                      error={errorDe}
                      onCambiar={(n) =>
                        setBorrador(
                          (b) => b && { ...b, nodos: b.nodos.map((x) => (x.id === n.id ? n : x)) },
                        )
                      }
                      onQuitar={() => setBorrador((b) => b && quitarNodo(b, nodo.id))}
                    />
                  ))}
                  {editable && (
                    <div className="flex flex-col gap-1">
                      <div>
                        <Button
                          variante="secondary"
                          disabled={generando || borrador.nodos.length >= ESCENARIO_MAX_NODOS}
                          onClick={() =>
                            setBorrador((b) => b && { ...b, nodos: [...b.nodos, nuevoNodo(b)] })
                          }
                        >
                          <Plus aria-hidden />
                          Agregar paso
                        </Button>
                      </div>
                      <p className="text-[12px] text-ds-text-secondary">
                        Luego elige en una opción «Continúa en el paso…» para llegar a él. Hasta{' '}
                        {ESCENARIO_MAX_NODOS} pasos y 3 decisiones seguidas.
                      </p>
                    </div>
                  )}
                </>
              )}

              {editable && borrador && (
                <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-ds-card bg-ds-surface px-5 py-3 shadow-ds-modal">
                  <p role="status" className="text-[13px] text-ds-text-secondary">
                    {cambios ? 'Tienes cambios sin guardar.' : 'Todo guardado.'}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variante="ghost"
                      disabled={!cambios || guardando || generando}
                      onClick={() => {
                        setBorrador(data.escenario)
                        setEnviado(false)
                      }}
                    >
                      Descartar
                    </Button>
                    <Button onClick={guardar} cargando={guardando} disabled={!cambios || generando}>
                      <Save aria-hidden />
                      Guardar cambios
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <aside
              aria-labelledby="vista-previa"
              className="flex flex-col gap-4 rounded-ds-card bg-ds-surface p-6 lg:sticky lg:top-6"
            >
              <div>
                <h2 id="vista-previa" className="flex items-center gap-2 text-[15px] font-semibold">
                  <Eye aria-hidden className="size-4" />
                  Vista previa
                </h2>
                <p className="text-[13px] text-ds-text-secondary">
                  Así lo verá el trabajador. Muestra la última versión guardada.
                </p>
              </div>
              {cambios && (
                <p className="rounded-ds-control bg-ds-warning-bg px-3 py-2 text-[13px] text-ds-text">
                  Guarda para ver tus cambios aquí.
                </p>
              )}
              {data.escenario ? (
                <Escenario key={data.capsula.actualizadoEn} juego={data.escenario} />
              ) : (
                <p className="text-[13px] text-ds-text-secondary">
                  Aparecerá cuando guardes o generes el escenario.
                </p>
              )}
            </aside>
          </div>
        </>
      )}
      <ConfirmDialog
        abierto={!!reemplazar}
        titulo="¿Reemplazar el escenario?"
        textoConfirmar="Generar y reemplazar"
        onConfirmar={() => reemplazar && generar(reemplazar)}
        onCerrar={() => setReemplazar(null)}
      >
        <p>
          La IA creará un escenario nuevo y reemplazará el actual
          {cambios ? ', incluidos los cambios que no guardaste' : ''}. Se descontarán créditos de IA
          de la empresa.
        </p>
      </ConfirmDialog>
    </AdminLayout>
  )
}
