import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BookOpen, Plus } from 'lucide-react'
import type {
  CapacitacionDto,
  CrearCapacitacionRequestDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { apiFetch, obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { AsignarPuestosModal } from './AsignarPuestosModal'

const inicial = {
  titulo: '',
  descripcion: '',
  categoria: '',
  duracionMinutos: '',
  notaMinima: '11',
  intentos: '1',
}
type Campo = keyof typeof inicial
const etiquetas: Record<Campo, string> = {
  titulo: 'Título',
  descripcion: 'Descripción',
  categoria: 'Categoría',
  duracionMinutos: 'Duración (minutos)',
  notaMinima: 'Nota mínima',
  intentos: 'Intentos permitidos',
}
const estados = {
  DRAFT: 'Borrador',
  IN_REVIEW: 'En revisión',
  OBSERVED: 'Observada',
  APPROVED: 'Aprobada',
  PUBLISHED: 'Publicada',
}
async function leer<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null)
  if (!response.ok)
    throw new Error(
      Array.isArray(data?.message)
        ? data.message.join('. ')
        : data?.message || 'No se pudo completar la operación',
    )
  return data as T
}
export function CapacitacionesPage({ asistida = false }: { asistida?: boolean }) {
  const sesion = obtenerUsuarioSesion()
  const permitido = sesion?.role === 'ADMINISTRADOR_EMPRESA' || sesion?.role === 'SUPERVISOR'
  const [items, setItems] = useState<CapacitacionDto[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState(false)
  const [datos, setDatos] = useState(inicial)
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [exito, setExito] = useState('')
  const [tema, setTema] = useState('')
  const [generando, setGenerando] = useState(false)
  const [errorIa, setErrorIa] = useState('')
  const solicitandoIa = useRef(false)
  const [asignando, setAsignando] = useState<CapacitacionDto | null>(null)
  const enviando = useRef(false)
  const formulario = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (!permitido) return
    let vigente = true
    apiFetch('/api/capacitaciones')
      .then(leer<CapacitacionDto[]>)
      .then((data) => {
        if (vigente) setItems(data)
      })
      .catch(() => {
        if (vigente)
          setError('No se pudieron cargar las capacitaciones. Recarga la página para reintentar.')
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [permitido])
  useEffect(() => {
    if (abierto) formulario.current?.querySelector('input')?.focus()
  }, [abierto])

  async function sugerir(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (solicitandoIa.current || !tema.trim()) return
    solicitandoIa.current = true
    setGenerando(true)
    setErrorIa('')
    setExito('')
    try {
      const propuesta = await leer<CrearCapacitacionRequestDto>(
        await apiFetch('/api/capacitaciones/sugerir-con-ia', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tema: tema.trim() }),
        }),
      )
      setDatos({
        titulo: propuesta.titulo,
        descripcion: propuesta.descripcion,
        categoria: propuesta.categoria,
        duracionMinutos: String(propuesta.duracionMinutos),
        notaMinima: String(propuesta.notaMinima ?? 11),
        intentos: String(propuesta.intentos),
      })
      setErrores({})
      setAbierto(true)
    } catch (fallo) {
      setErrorIa(fallo instanceof Error ? fallo.message : 'No se pudo generar la propuesta.')
    } finally {
      setGenerando(false)
      solicitandoIa.current = false
    }
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (enviando.current) return
    const fallos: Partial<Record<Campo, string>> = {}
    for (const campo of Object.keys(inicial) as Campo[]) {
      if (!datos[campo].trim()) fallos[campo] = 'Este campo es obligatorio'
    }
    for (const campo of ['duracionMinutos', 'intentos'] as const) {
      const valor = Number(datos[campo])
      if (!fallos[campo] && (!Number.isInteger(valor) || valor < 1 || valor > 2147483647))
        fallos[campo] = 'Ingresa un número entero mayor que cero'
    }
    const nota = Number(datos.notaMinima)
    if (
      !fallos.notaMinima &&
      (!Number.isFinite(nota) ||
        nota < 0 ||
        nota > 20 ||
        Math.abs(nota * 100 - Math.round(nota * 100)) > 0.000001)
    )
      fallos.notaMinima = 'Ingresa una nota de 0 a 20, con hasta dos decimales'
    setErrores(fallos)
    if (Object.keys(fallos).length) {
      requestAnimationFrame(() =>
        formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    enviando.current = true
    setGuardando(true)
    setError('')
    setExito('')
    const cuerpo: CrearCapacitacionRequestDto = {
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion.trim(),
      categoria: datos.categoria.trim(),
      duracionMinutos: Number(datos.duracionMinutos),
      notaMinima: nota,
      intentos: Number(datos.intentos),
    }
    try {
      const creada = await leer<CapacitacionDto>(
        await apiFetch('/api/capacitaciones', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cuerpo),
        }),
      )
      setItems((actual) => [creada, ...actual])
      setAbierto(false)
      setDatos(inicial)
      setExito('Capacitación creada en Borrador: ' + creada.titulo)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar. Inténtalo nuevamente.')
    } finally {
      setGuardando(false)
      enviando.current = false
    }
  }
  if (!permitido)
    return (
      <main className="ds-app min-h-screen p-8">
        <Alerta>No tienes permiso para crear capacitaciones.</Alerta>
        <a href="/login">Ir al inicio de sesión</a>
      </main>
    )
  return (
    <AdminLayout
      rol={sesion.role as 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR'}
      modulo={asistida ? 'Contenido IA' : 'Capacitaciones'}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold tracking-[-1px] text-ds-text">
            {asistida ? 'Contenido IA' : 'Capacitaciones'}
          </h1>
          <p className="mt-1 text-sm text-ds-text-secondary">
            {asistida
              ? 'Genera una ficha de capacitación, revísala y guárdala como borrador.'
              : sesion.role === 'SUPERVISOR'
                ? 'Crea y consulta tus capacitaciones.'
                : 'Gestiona las capacitaciones de tu empresa.'}
          </p>
        </div>
        {!abierto && (
          <Button
            disabled={cargando || generando}
            onClick={() => {
              setAbierto(true)
              setExito('')
              setErrores({})
            }}
          >
            <Plus aria-hidden />
            {asistida ? 'Crear manualmente' : 'Nueva capacitación'}
          </Button>
        )}
      </div>
      {error && <Alerta>{error}</Alerta>}
      {asistida && !abierto && (
        <form
          onSubmit={sugerir}
          className="space-y-4 rounded-ds-card border border-ds-border bg-ds-surface p-5"
        >
          {errorIa && <Alerta>{errorIa}</Alerta>}
          <Field
            id="tema-ia"
            label="Tema de la capacitación"
            ayuda="Describe el objetivo y a quién va dirigida."
          >
            <textarea
              id="tema-ia"
              required
              maxLength={1000}
              disabled={generando}
              value={tema}
              onChange={(e) => setTema(e.target.value)}
              className={claseControl + ' h-28 py-3'}
            />
          </Field>
          <Button type="submit" cargando={generando} disabled={!tema.trim()}>
            Generar propuesta
          </Button>
        </form>
      )}
      {exito && (
        <p role="status" className="rounded-ds-control bg-ds-accent-subtle p-4 text-ds-accent">
          {exito}
        </p>
      )}
      {abierto && (
        <form
          ref={formulario}
          noValidate
          onSubmit={guardar}
          className="rounded-ds-card border border-ds-border bg-ds-surface p-6"
        >
          <div className="mb-6 flex items-start gap-3">
            <BookOpen className="text-ds-accent" aria-hidden />
            <div>
              <h2 className="text-lg font-semibold text-ds-text">Nueva capacitación</h2>
              <p className="mt-1 text-sm text-ds-text-secondary">
                Todos los campos son obligatorios. Se guardará como Borrador.
              </p>
            </div>
          </div>
          <fieldset disabled={guardando} className="grid gap-5 md:grid-cols-2">
            {(Object.keys(inicial) as Campo[]).map((campo) => (
              <Field
                key={campo}
                id={campo}
                label={etiquetas[campo]}
                error={errores[campo]}
                className={campo === 'descripcion' || campo === 'titulo' ? 'md:col-span-2' : ''}
                ayuda={campo === 'notaMinima' ? 'Escala de 0 a 20. Valor inicial: 11.' : undefined}
              >
                {campo === 'descripcion' ? (
                  <textarea
                    id={campo}
                    required
                    maxLength={5000}
                    className={claseControl + ' h-28 py-3'}
                    value={datos[campo]}
                    onChange={(e) => setDatos({ ...datos, [campo]: e.target.value })}
                  />
                ) : (
                  <input
                    id={campo}
                    required
                    className={claseControl}
                    type={campo === 'titulo' || campo === 'categoria' ? 'text' : 'number'}
                    maxLength={campo === 'titulo' ? 200 : campo === 'categoria' ? 120 : undefined}
                    min={campo === 'notaMinima' ? 0 : 1}
                    max={campo === 'notaMinima' ? 20 : 2147483647}
                    step={campo === 'notaMinima' ? '0.01' : '1'}
                    value={datos[campo]}
                    onChange={(e) => setDatos({ ...datos, [campo]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </fieldset>
          <div className="mt-6 flex justify-end gap-3 border-t border-ds-border pt-5">
            <Button
              variante="secondary"
              disabled={guardando}
              onClick={() => {
                setAbierto(false)
                setDatos(inicial)
                setErrores({})
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" cargando={guardando}>
              {asistida ? 'Guardar borrador' : 'Crear'}
            </Button>
          </div>
        </form>
      )}
      <section
        aria-label="Listado de capacitaciones"
        className="overflow-hidden rounded-ds-card border border-ds-border bg-ds-surface"
      >
        {cargando ? (
          <p role="status" className="p-8 text-ds-text-secondary">
            Cargando capacitaciones…
          </p>
        ) : !items.length ? (
          <div className="p-10 text-center">
            <BookOpen className="mx-auto mb-3 text-ds-accent" aria-hidden />
            <h2 className="font-medium text-ds-text">Todavía no hay capacitaciones</h2>
            <p className="mt-1 text-sm text-ds-text-secondary">
              Crea la primera para empezar a preparar su contenido.
            </p>
          </div>
        ) : (
          <div className="apollo-table-viewport mx-3 mb-3 overflow-x-auto rounded-[17px]">
            <table className="apollo-table w-full min-w-[850px] border-collapse text-left text-sm">
              <thead>
                <tr>
                  {[
                    'Capacitación',
                    'Categoría',
                    'Duración',
                    'Nota mínima',
                    'Intentos',
                    'Estado',
                    'Contenido',
                  ].map((t) => (
                    <th key={t} scope="col" className="px-5 py-3.5 text-[11px] font-semibold">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="text-ds-text">
                    <td className="max-w-[24rem] break-words px-5 py-4 font-medium">
                      {item.titulo}
                    </td>
                    <td className="px-5 py-4">{item.categoria}</td>
                    <td className="whitespace-nowrap px-5 py-4">{item.duracionMinutos} min</td>
                    <td className="px-5 py-4">{item.notaMinima} / 20</td>
                    <td className="px-5 py-4">{item.intentos}</td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center rounded-full border border-ds-accent/15 bg-ds-accent-subtle px-2.5 py-1 text-[11px] font-medium text-ds-accent">
                        {estados[item.estado]}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col gap-1 whitespace-nowrap">
                        <a
                          className="font-medium text-ds-accent hover:underline"
                          href={`/${sesion.role === 'SUPERVISOR' ? 'supervisor' : 'admin'}/capacitaciones/${item.id}/revision`}
                        >
                          Preparar y revisar
                        </a>
                        <a
                          className="font-medium text-ds-accent hover:underline"
                          href={
                            (sesion.role === 'SUPERVISOR' ? '/supervisor' : '/admin') +
                            '/capacitaciones/' +
                            item.id +
                            '/materiales'
                          }
                        >
                          Abrir material
                        </a>
                        <a
                          className="font-medium text-ds-accent hover:underline"
                          href={
                            (sesion.role === 'SUPERVISOR' ? '/supervisor' : '/admin') +
                            '/capacitaciones/' +
                            item.id +
                            '/capsulas'
                          }
                        >
                          Organizar cápsulas
                        </a>
                        {sesion.role === 'ADMINISTRADOR_EMPRESA' && (
                          <button
                            type="button"
                            className="text-left font-medium text-ds-accent hover:underline"
                            onClick={() => setAsignando(item)}
                          >
                            Asignar a puestos
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <AsignarPuestosModal capacitacion={asignando} onCerrar={() => setAsignando(null)} />
    </AdminLayout>
  )
}
