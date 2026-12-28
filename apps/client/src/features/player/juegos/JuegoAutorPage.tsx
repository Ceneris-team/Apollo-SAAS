import { lazy, Suspense, useEffect, useState } from 'react'
import { mensajeValidacionZod, validarJuegoAutor, z } from '@apollo/schemas'
import { juegoFetch } from './juegosApi'
import { CapsulasCapacitacionModal } from '../../trabajador/CapsulasCapacitacionModal'
import { Modal } from '../../../shared/components/ui/Modal'
import { CargaContenido } from '../../../shared/components/ui/Carga'
import { JuegoEditor } from './editor/JuegoEditor'
import {
  leerJuegoDraft,
  nuevoJuego,
  plantillasJuego,
  type JuegoDraft,
  type PlantillaJuego,
} from './editor/juegoDraft'
import { Button } from '../../../shared/components/ui/Button'
import { notify } from '../../../shared/lib/toast'
import {
  ESTADO_CAPACITACION,
  type EstadoCapacitacion,
} from '../../../shared/components/ui/DataDisplay'

const JuegoVistaPrevia = lazy(() => import('./JuegoTrabajadorPage'))

type Revision = {
  id: string
  estado: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED'
  contenido: unknown
}
type ContextoAutor = { revision: Revision | null; estadoCurso: EstadoCapacitacion }

const etiquetas = { DRAFT: 'Borrador', IN_REVIEW: 'En revisión', PUBLISHED: 'Publicado' }

function errorEditor(error: z.ZodError) {
  const nombres: Record<string, string> = {
    steps: 'Pasos',
    items: 'Elementos',
    opciones: 'Opciones',
    texto: 'Texto',
    explanation: 'Explicación',
    correctaId: 'Respuesta correcta',
    opcionesIds: 'Opciones de respuesta',
    pointsPerHit: 'Puntos por acierto',
    passingScore: 'Puntaje mínimo',
    segundos: 'Tiempo',
    title: 'Título',
    documentAsset: 'Documento',
    assets: 'Archivo PDF',
    consecuencia: 'Consecuencia',
    imagenUrl: 'URL de imagen',
    pages: 'Número de páginas',
  }
  return (
    error.issues
      .map((issue) => {
        const ruta = issue.path
          .flatMap((parte) =>
            typeof parte === 'number'
              ? [String(parte + 1)]
              : nombres[parte]
                ? [nombres[parte]]
                : [],
          )
          .join(' · ')
        return [ruta, mensajeValidacionZod(issue)].filter(Boolean).join(': ')
      })
      .join(' · ') || 'Revisa los campos del juego.'
  )
}

function tieneTextoEscrito(valor: unknown): boolean {
  if (Array.isArray(valor)) return valor.some(tieneTextoEscrito)
  if (!valor || typeof valor !== 'object') return false
  return Object.entries(valor).some(([clave, campo]) => {
    if (
      ['texto', 'title', 'explanation', 'consecuencia'].includes(clave) &&
      typeof campo === 'string'
    ) {
      const texto = campo.trim()
      if (texto && !(clave === 'texto' && ['verdadero', 'falso'].includes(texto.toLowerCase())))
        return true
    }
    return tieneTextoEscrito(campo)
  })
}

export default function JuegoAutorPage({
  cursoId,
  capsulaId,
  puedePublicar,
  plataforma = false,
}: {
  cursoId: string
  capsulaId: string
  puedePublicar: boolean
  plataforma?: boolean
}) {
  const endpoint = `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/juego`
  const base = puedePublicar ? 'admin' : 'supervisor'
  const [revision, setRevision] = useState<Revision | null>(null)
  const [estadoCurso, setEstadoCurso] = useState<EstadoCapacitacion | null>(null)
  const [juego, setJuego] = useState<JuegoDraft | null>(null)
  const [guardado, setGuardado] = useState('')
  const [cargado, setCargado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [previa, setPrevia] = useState(false)
  const [temaEscenario, setTemaEscenario] = useState('')
  const [generandoEscenario, setGenerandoEscenario] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void juegoFetch<ContextoAutor>(`${endpoint}?contexto=1`, { signal: controller.signal })
      .then(({ revision: next, estadoCurso: estado }) => {
        if (controller.signal.aborted) return
        setEstadoCurso(estado)
        setRevision(next)
        const borrador = next ? leerJuegoDraft(next.contenido) : null
        setJuego(borrador)
        setGuardado(borrador ? JSON.stringify(borrador) : '')
        setCargado(true)
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted)
          setError(err instanceof z.ZodError ? errorEditor(err) : err.message)
      })
    return () => controller.abort()
  }, [endpoint])

  async function ejecutar(accion: 'borrador' | 'enviar' | 'publicar') {
    if (bloqueoCurso || (soloLectura && accion !== 'publicar') || ocupado) return
    setOcupado(true)
    setError('')
    setMensaje('')
    try {
      let contenido: unknown
      if (accion === 'borrador') {
        contenido = validarJuegoAutor(juego)
      }
      const next = await (accion === 'borrador'
        ? juegoFetch<Revision>(`${endpoint}/borrador`, {
            method: 'PUT',
            body: JSON.stringify(contenido),
            headers: { 'Content-Type': 'application/json' },
          })
        : juegoFetch<Revision>(`${endpoint}/${revision?.id}/${accion}`, { method: 'POST' }))
      setRevision(next)
      setPrevia(false)
      const borrador = leerJuegoDraft(next.contenido)
      setJuego(borrador)
      setGuardado(JSON.stringify(borrador))
      const confirmacion =
        accion === 'borrador'
          ? 'Cambios del juego guardados correctamente'
          : accion === 'enviar'
            ? 'Juego enviado a revisión'
            : 'Juego publicado correctamente'
      setMensaje(confirmacion)
      notify.success(confirmacion)
    } catch (err) {
      const detalle =
        err instanceof z.ZodError
          ? errorEditor(err)
          : err instanceof Error
            ? err.message
            : 'No se pudo guardar el juego.'
      setError(detalle)
      notify.error('No se pudieron guardar los cambios del juego', { message: detalle })
    } finally {
      setOcupado(false)
    }
  }

  async function generarEscenario() {
    if (soloLectura || ocupado || generandoEscenario) return
    if (juego && (revision || tieneTextoEscrito(juego))) {
      const textoConfirmacion =
        JSON.stringify(juego) !== guardado
          ? 'La generación reemplazará los cambios del escenario que no has guardado. ¿Continuar?'
          : 'La generación reemplazará el escenario actual. ¿Continuar?'
      if (!window.confirm(textoConfirmacion)) return
    }
    setGenerandoEscenario(true)
    setError('')
    setMensaje('')
    try {
      const next = await juegoFetch<Revision>(`${endpoint}/generar-escenario`, {
        method: 'POST',
        body: JSON.stringify({ tema: temaEscenario }),
        headers: { 'Content-Type': 'application/json' },
      })
      setRevision(next)
      const borrador = leerJuegoDraft(next.contenido)
      setJuego(borrador)
      setGuardado(JSON.stringify(borrador))
      setMensaje('Escenario generado')
      notify.success('Escenario generado y guardado como borrador')
      setPrevia(false)
    } catch (err) {
      const detalle = err instanceof Error ? err.message : 'No se pudo generar el escenario.'
      setError(detalle)
      notify.error('No se pudo generar el escenario', { message: detalle })
    } finally {
      setGenerandoEscenario(false)
    }
  }

  const bloqueoCurso =
    estadoCurso === 'IN_REVIEW'
      ? 'La capacitación está en revisión. Devuélvela a borrador para modificar el juego.'
      : estadoCurso === 'PUBLISHED' && !puedePublicar && !plataforma
        ? 'La capacitación está publicada. Solicita al administrador que la devuelva a borrador para editar el juego.'
        : ''
  const soloLectura = plataforma || Boolean(bloqueoCurso) || revision?.estado === 'IN_REVIEW'
  const motivoLectura =
    (plataforma
      ? 'La edición de juegos está disponible para administradores de empresa y supervisores.'
      : bloqueoCurso) ||
    (revision?.estado === 'IN_REVIEW'
      ? 'El juego está en revisión. Sus datos están bloqueados hasta que se resuelva la revisión.'
      : '')
  const sinGuardar = !!juego && JSON.stringify(juego) !== guardado
  function cambiar(borrador: JuegoDraft) {
    setJuego(borrador)
    setPrevia(false)
    setError('')
    setMensaje('')
  }
  const boton = 'w-fit rounded-ds-control border border-ds-border px-4 py-2 disabled:opacity-50'
  return (
    <main className="ds-app mx-auto grid min-h-screen max-w-5xl content-start gap-5 p-4 sm:p-6">
      <a
        href={plataforma ? '/superadmin' : `/${base}/capacitaciones/${cursoId}/capsulas`}
        className="text-ds-accent underline"
      >
        {plataforma ? 'Volver al espacio de administración' : 'Volver a las cápsulas'}
      </a>
      <h1 className="text-2xl font-semibold">Configurar juego</h1>
      {error && (
        <p
          role="alert"
          className="rounded-ds-control border border-ds-danger/30 bg-ds-danger-bg p-3 text-sm text-ds-danger"
        >
          {error}
        </p>
      )}
      {!cargado && !error && <CargaContenido mensaje="Cargando revisión…" />}
      {cargado && (
        <>
          {mensaje && <p role="status">{mensaje}</p>}
          <div className="rounded-ds-control border border-ds-border bg-ds-surface p-3 text-sm">
            {estadoCurso && <p>Capacitación: {ESTADO_CAPACITACION[estadoCurso].etiqueta}</p>}
            <p>
              Juego: {revision ? etiquetas[revision.estado] : 'Sin configurar'} ·{' '}
              {soloLectura ? 'Solo lectura' : 'Editable'}
            </p>
            {motivoLectura && <p className="mt-1 text-ds-text-secondary">{motivoLectura}</p>}
            {!soloLectura && revision?.estado === 'PUBLISHED' && (
              <p className="mt-1 text-ds-text-secondary">
                Al guardar se creará un borrador para revisión, conservando el juego publicado.
              </p>
            )}
          </div>
          {!soloLectura && (
            <div className="grid gap-2 rounded-ds-control border border-ds-border p-4">
              <label className="grid gap-2 text-sm">
                Situación o tema para generar
                <input
                  className="rounded-ds-control border border-ds-border px-3 py-2"
                  value={temaEscenario}
                  maxLength={1000}
                  onChange={(event) => setTemaEscenario(event.target.value)}
                  placeholder="Ej. Enchufe dañado antes de iniciar una tarea"
                />
              </label>
              <button
                type="button"
                className={boton}
                disabled={ocupado || generandoEscenario || !temaEscenario.trim()}
                onClick={() => void generarEscenario()}
              >
                {generandoEscenario ? 'Generando escenario…' : 'Generar escenario con IA'}
              </button>
            </div>
          )}
          {!juego && !soloLectura ? (
            <section className="grid gap-3" aria-label="Elegir plantilla">
              <h2 className="font-semibold">Selecciona el tipo de juego</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(Object.keys(plantillasJuego) as PlantillaJuego[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => cambiar(nuevoJuego(id))}
                    className="grid min-h-28 gap-2 rounded-ds-card border border-ds-border bg-ds-surface p-4 text-left hover:border-ds-accent focus-visible:outline-2 focus-visible:outline-ds-accent"
                  >
                    <span className="font-semibold">{plantillasJuego[id].titulo}</span>
                    <span className="text-sm text-ds-text-secondary">
                      {plantillasJuego[id].descripcion}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : juego ? (
            <>
              {!revision && (
                <Button
                  variante="outline"
                  className="w-fit"
                  disabled={ocupado}
                  onClick={() => {
                    if (
                      window.confirm('¿Cambiar de plantilla? Se perderán los datos sin guardar.')
                    ) {
                      setJuego(null)
                      setError('')
                    }
                  }}
                >
                  Cambiar plantilla
                </Button>
              )}
              <JuegoEditor juego={juego} onChange={cambiar} lectura={soloLectura || ocupado} />
            </>
          ) : null}
          <div className="flex flex-wrap gap-3">
            {revision && (
              <button
                type="button"
                className={boton}
                disabled={ocupado || sinGuardar}
                onClick={() => setPrevia(true)}
              >
                Vista previa
              </button>
            )}
            {!soloLectura && (
              <button
                type="button"
                className={boton}
                disabled={ocupado || !juego || !sinGuardar}
                onClick={() => void ejecutar('borrador')}
              >
                Guardar borrador
              </button>
            )}
            {!soloLectura && revision?.estado === 'DRAFT' && (
              <button
                type="button"
                className={boton}
                disabled={ocupado || sinGuardar}
                onClick={() => void ejecutar('enviar')}
              >
                Enviar a revisión
              </button>
            )}
            {!bloqueoCurso && revision?.estado === 'IN_REVIEW' && puedePublicar && (
              <button
                type="button"
                className={boton}
                disabled={ocupado}
                onClick={() => void ejecutar('publicar')}
              >
                Publicar juego
              </button>
            )}
          </div>
          {!soloLectura && juego && !sinGuardar && (
            <p className="text-sm text-ds-text-secondary">
              Todos los cambios están guardados. Modifica algún campo para habilitar el guardado.
            </p>
          )}
          {plataforma && previa ? (
            <Modal
              abierto
              titulo="Vista previa del juego"
              ancho={1200}
              onCerrar={() => setPrevia(false)}
            >
              <Suspense fallback={<CargaContenido mensaje="Cargando actividad…" />}>
                <JuegoVistaPrevia cursoId={cursoId} capsulaId={capsulaId} vistaPrevia />
              </Suspense>
            </Modal>
          ) : (
            <CapsulasCapacitacionModal
              capacitacion={previa ? { id: cursoId, capsulaId } : null}
              espacio={base}
              onCerrar={() => setPrevia(false)}
            />
          )}
        </>
      )}
    </main>
  )
}
