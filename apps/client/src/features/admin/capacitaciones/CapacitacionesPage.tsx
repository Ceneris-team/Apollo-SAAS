import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { TrabajoPropuestaIaDto } from '@apollo/shared/src/dtos/propuesta-ia.dto'
import {
  BarChart3,
  BookOpen,
  CircleHelp,
  Eye,
  FileUp,
  Layers,
  Pencil,
  Play,
  Plus,
  Settings,
  Table2,
} from 'lucide-react'
import type {
  CapacitacionDto,
  CrearCapacitacionRequestDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { ActionMenu } from '../../../shared/components/ui/ActionMenu'
import {
  EmptyState,
  ESTADO_CAPACITACION,
  EstadoCapacitacionBadge,
  FiltroPastillas,
  Mosaico,
  type EstadoCapacitacion,
} from '../../../shared/components/ui/DataDisplay'
import { TituloPagina } from '../../../shared/components/layout/TituloPagina'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { apiFetch, obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { abrirEnAplicacion, navegarEnAplicacion } from '../../../shared/lib/navegacion'
import { SeguimientoPropuestaIa } from './SeguimientoPropuestaIa'
import { notify } from '../../../shared/lib/toast'
import { motivoEdicionCurso } from './CabeceraCapacitacion'

const inicial = {
  titulo: '',
  descripcion: '',
  categoria: '',
  duracionMinutos: '',
  notaMinima: '11',
  intentos: '1',
}
type Campo = keyof typeof inicial
// HU-12 (CA1) / DEF-167: la ficha solo deja corregir estos datos; nota e intentos
// se gestionan en Configuración.
const CAMPOS_EDITABLES = ['titulo', 'descripcion', 'categoria', 'duracionMinutos'] as const
// Estados en los que el creador todavía puede corregir la ficha.
const EDITABLE_ESTADOS: ReadonlyArray<CapacitacionDto['estado']> = ['DRAFT', 'OBSERVED']
const etiquetas: Record<Campo, string> = {
  titulo: 'Título',
  descripcion: 'Descripción',
  categoria: 'Categoría',
  duracionMinutos: 'Duración (minutos)',
  notaMinima: 'Nota mínima',
  intentos: 'Intentos permitidos',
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
  // DEF-167: capacitación en edición (null = alta nueva).
  const [editando, setEditando] = useState<CapacitacionDto | null>(null)
  const [datos, setDatos] = useState(inicial)
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [exito, setExito] = useState('')
  const [tema, setTema] = useState('')
  const [propuesta, setPropuesta] = useState<{ id: string; json: string; ejemplo: boolean }>()
  const [generandoPrevia, setGenerandoPrevia] = useState<'ia' | 'ejemplo' | null>(null)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const claveTrabajo = `apollo-propuesta-ia:${sesion?.tenantId}:${sesion?.id}`
  const [trabajoId, setTrabajoId] = useState(() => sessionStorage.getItem(claveTrabajo))
  const seguimiento = useQuery({
    queryKey: ['propuesta-ia', claveTrabajo, trabajoId],
    enabled: asistida && Boolean(trabajoId) && sesion?.role === 'ADMINISTRADOR_EMPRESA',
    queryFn: ({ signal }) =>
      apiFetch(`/api/capacitaciones/propuestas-ia/${trabajoId}`, {
        cache: 'no-store',
        signal,
      }).then(leer<TrabajoPropuestaIaDto>),
    refetchInterval: ({ state }) => {
      const paso = state.data?.paso
      return paso === 'COMPLETO' || paso === 'FALLIDO' || state.error ? false : 1000
    },
    retry: false,
  })
  const generando = Boolean(
    asistida &&
    trabajoId &&
    !seguimiento.error &&
    seguimiento.data?.paso !== 'COMPLETO' &&
    seguimiento.data?.paso !== 'FALLIDO',
  )
  const cursoCreado = asistida ? seguimiento.data?.cursoId : undefined
  // HU-12: el inicio del administrador enlaza aquí con ?estado=IN_REVIEW.
  const [filtro, setFiltro] = useState<'TODAS' | EstadoCapacitacion>(() => {
    const estado = new URLSearchParams(window.location.search).get('estado')
    return estado && estado in ESTADO_CAPACITACION ? (estado as EstadoCapacitacion) : 'TODAS'
  })
  const administrador = sesion?.role === 'ADMINISTRADOR_EMPRESA'
  const visibles = filtro === 'TODAS' ? items : items.filter((i) => i.estado === filtro)
  const enviando = useRef(false)
  const formulario = useRef<HTMLFormElement>(null)
  const notificado = useRef('')
  useEffect(() => {
    const trabajo = seguimiento.data
    if (!asistida || !trabajo || !['COMPLETO', 'FALLIDO'].includes(trabajo.paso)) return
    const clave = `${trabajo.id}:${trabajo.paso}`
    if (notificado.current === clave) return
    notificado.current = clave
    if (trabajo.paso === 'COMPLETO') {
      notify.success('Validación aprobada', 'La capacitación se creó correctamente en Borrador.')
      return
    }
    const errores = trabajo.informe.at(-1)?.errores ?? []
    const detalle = errores
      .slice(0, 3)
      .map(({ ruta, mensaje }) => `${ruta}: ${mensaje}`)
      .join('\n')
    notify.error('La propuesta no pasó la validación', {
      message: detalle
        ? `${detalle}${errores.length > 3 ? `\nY ${errores.length - 3} errores más en el informe.` : ''}`
        : trabajo.mensaje,
    })
  }, [asistida, seguimiento.data])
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
  }, [permitido, cursoCreado])
  useEffect(() => {
    if (abierto) formulario.current?.querySelector('input')?.focus()
  }, [abierto])

  async function cargarPrevia(ejemplo: boolean) {
    if (generando || generandoPrevia || corrigiendo || (!ejemplo && !tema.trim())) return
    setExito('')
    setError('')
    setGenerandoPrevia(ejemplo ? 'ejemplo' : 'ia')
    try {
      const previa = await leer<{ id: string; json: string }>(
        await apiFetch('/api/capacitaciones/propuestas-ia/vista-previa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ejemplo ? { ejemplo: true } : { tema: tema.trim() }),
        }),
      )
      if (!previa?.id || typeof previa.json !== 'string') {
        throw new Error('El servidor no devolvió una vista previa de la propuesta.')
      }
      setPropuesta({ ...previa, ejemplo })
    } catch (fallo) {
      const mensaje =
        fallo instanceof TypeError
          ? 'No se pudo conectar con el servicio de generación.'
          : fallo instanceof Error
            ? fallo.message
            : 'No se pudo generar la propuesta.'
      setError(mensaje)
      notify.error('No se pudo generar la propuesta', { message: mensaje })
    } finally {
      setGenerandoPrevia(null)
    }
  }

  async function corregirPropuesta(instrucciones: string) {
    if (!trabajoId || corrigiendo || generandoPrevia || propuesta) return
    setCorrigiendo(true)
    setError('')
    try {
      const previa = await leer<{ id: string; json: string }>(
        await apiFetch(`/api/capacitaciones/propuestas-ia/${trabajoId}/corregir`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ instrucciones }),
        }),
      )
      setPropuesta({ ...previa, ejemplo: false })
      notify.success('Nueva salida de IA generada', 'Revisa el JSON antes de volver a validarla.')
    } catch (fallo) {
      const mensaje = fallo instanceof Error ? fallo.message : 'No se pudo corregir la propuesta.'
      setError(mensaje)
      notify.error('No se pudo corregir con IA', { message: mensaje })
    } finally {
      setCorrigiendo(false)
    }
  }

  async function validarPropuesta() {
    if (!propuesta || enviando.current) return
    enviando.current = true
    setGuardando(true)
    setError('')
    try {
      const { id } = await leer<{ id: string }>(
        await apiFetch('/api/capacitaciones/propuestas-ia', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vistaPreviaId: propuesta.id }),
        }),
      )
      setTrabajoId(id)
      sessionStorage.setItem(claveTrabajo, id)
      setPropuesta(undefined)
    } catch (fallo) {
      const mensaje =
        fallo instanceof TypeError
          ? 'No se pudo conectar con el servicio de validación.'
          : fallo instanceof Error
            ? fallo.message
            : 'No se pudo enviar la propuesta a validación.'
      setError(mensaje)
      notify.error('No se pudo iniciar la validación', { message: mensaje })
    } finally {
      setGuardando(false)
      enviando.current = false
    }
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (enviando.current) return
    const fallos: Partial<Record<Campo, string>> = {}
    // DEF-167: al editar la ficha solo se validan y envían los datos editables.
    const campos: ReadonlyArray<Campo> = editando
      ? CAMPOS_EDITABLES
      : (Object.keys(inicial) as Campo[])
    for (const campo of campos) {
      if (!datos[campo].trim()) fallos[campo] = 'Este campo es obligatorio'
    }
    const enteros: ReadonlyArray<Campo> = editando
      ? ['duracionMinutos']
      : ['duracionMinutos', 'intentos']
    for (const campo of enteros) {
      const valor = Number(datos[campo])
      if (!fallos[campo] && (!Number.isInteger(valor) || valor < 1 || valor > 2147483647))
        fallos[campo] = 'Ingresa un número entero mayor que cero'
    }
    const nota = Number(datos.notaMinima)
    if (
      !editando &&
      !fallos.notaMinima &&
      (!Number.isFinite(nota) ||
        nota < 0 ||
        nota > 20 ||
        Math.abs(nota * 100 - Math.round(nota * 100)) > 0.000001)
    )
      fallos.notaMinima = 'Ingresa una nota de 0 a 20, con hasta dos decimales'
    setErrores(fallos)
    if (Object.keys(fallos).length) {
      notify.error('Revisa los datos de la capacitación', {
        message: Object.values(fallos).join('. '),
      })
      requestAnimationFrame(() =>
        formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    enviando.current = true
    setGuardando(true)
    setError('')
    setExito('')
    try {
      if (editando) {
        // DEF-167: corrige los datos de la ficha de una capacitación editable.
        const cambios = {
          titulo: datos.titulo.trim(),
          descripcion: datos.descripcion.trim(),
          categoria: datos.categoria.trim(),
          duracionMinutos: Number(datos.duracionMinutos),
        }
        await leer(
          await apiFetch(`/api/capacitaciones/${editando.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cambios),
          }),
        )
        setItems((actual) => actual.map((i) => (i.id === editando.id ? { ...i, ...cambios } : i)))
        setAbierto(false)
        setEditando(null)
        setDatos(inicial)
        setExito('Capacitación actualizada: ' + cambios.titulo)
        notify.success('Capacitación actualizada')
        return
      }
      const cuerpo: CrearCapacitacionRequestDto = {
        titulo: datos.titulo.trim(),
        descripcion: datos.descripcion.trim(),
        categoria: datos.categoria.trim(),
        duracionMinutos: Number(datos.duracionMinutos),
        notaMinima: nota,
        intentos: Number(datos.intentos),
      }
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
      notify.success('Capacitación creada en Borrador', creada.titulo)
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : 'No se pudo guardar. Inténtalo nuevamente.'
      setError(mensaje)
      notify.error('No se pudo guardar la capacitación', { message: mensaje })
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
      <TituloPagina titulo={asistida ? 'Contenido IA' : 'Capacitaciones'} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        {(asistida || sesion.role === 'SUPERVISOR') && (
          <div className="min-w-0">
            <p className="text-[14px] text-ds-text-secondary">
              {asistida
                ? 'Genera una ficha de capacitación, revísala y guárdala como borrador.'
                : 'Crea tus capacitaciones y envíalas a revisión del administrador para publicarlas.'}
            </p>
          </div>
        )}
        {((administrador && !asistida) || (!abierto && !propuesta)) && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {administrador && !asistida && (
              <Button asChild variante="outline">
                <a href="/admin/capacitaciones/matriz-puestos">
                  <Table2 aria-hidden />
                  Asignar por puesto
                </a>
              </Button>
            )}
            {!abierto && !propuesta && (
              <Button
                disabled={cargando || Boolean(generandoPrevia)}
                onClick={() => {
                  setAbierto(true)
                  setEditando(null)
                  setDatos(inicial)
                  setPropuesta(undefined)
                  setExito('')
                  setErrores({})
                }}
              >
                <Plus aria-hidden />
                {asistida ? 'Crear manualmente' : 'Nueva capacitación'}
              </Button>
            )}
          </div>
        )}
      </div>
      {error && <Alerta>{error}</Alerta>}
      {asistida && trabajoId && (
        <SeguimientoPropuestaIa
          trabajo={seguimiento.data}
          fallo={seguimiento.error?.message}
          consultando={seguimiento.isFetching}
          recuperar={() => void seguimiento.refetch()}
          corregir={corregirPropuesta}
          corrigiendo={corrigiendo}
          bloqueada={Boolean(propuesta || generandoPrevia)}
        />
      )}
      {asistida && !abierto && !propuesta && (
        <form
          onSubmit={(evento) => {
            evento.preventDefault()
            void cargarPrevia(false)
          }}
          className="space-y-4 rounded-ds-card bg-ds-surface p-6"
        >
          <Field
            id="tema-ia"
            label="Tema de la capacitación"
            ayuda="Incluye el tema, el objetivo y a quién va dirigida la capacitación."
          >
            <textarea
              id="tema-ia"
              required
              maxLength={1000}
              disabled={generando || Boolean(generandoPrevia) || corrigiendo}
              value={tema}
              onChange={(e) => setTema(e.target.value)}
              className={claseControl + ' h-28 py-3'}
            />
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              cargando={generandoPrevia === 'ia'}
              disabled={generando || Boolean(generandoPrevia) || corrigiendo || !tema.trim()}
            >
              Generar propuesta
            </Button>
            <Button
              type="button"
              variante="outline"
              cargando={generandoPrevia === 'ejemplo'}
              disabled={generando || Boolean(generandoPrevia) || corrigiendo}
              onClick={() => void cargarPrevia(true)}
            >
              Cargar examen de prueba
            </Button>
          </div>
        </form>
      )}
      {propuesta && (
        <section
          className="min-w-0 space-y-4 rounded-ds-card bg-ds-surface p-6"
          aria-label="Vista previa de la propuesta"
        >
          <div>
            <h2 className="text-lg font-semibold">
              {propuesta.ejemplo
                ? 'Vista previa del examen de prueba'
                : 'Vista previa del JSON generado'}
            </h2>
            <p className="text-sm text-ds-text-secondary">
              {propuesta.ejemplo
                ? 'Este ejemplo se valida sin llamar a un proveedor de IA.'
                : 'Revisa la salida de la IA antes de enviarla al worker.'}
            </p>
          </div>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-ds-control bg-ds-secondary p-4 text-sm">
            {propuesta.json}
          </pre>
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variante="secondary"
              disabled={guardando}
              onClick={() => setPropuesta(undefined)}
            >
              Volver
            </Button>
            <Button cargando={guardando} onClick={() => void validarPropuesta()}>
              Validar y crear borrador
            </Button>
          </div>
        </section>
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
          className="rounded-ds-card bg-ds-surface p-6"
        >
          <div className="mb-6 flex items-start gap-3">
            <Mosaico>
              <BookOpen />
            </Mosaico>
            <div>
              <h2 className="text-[17px] font-semibold text-ds-text">
                {editando ? 'Editar capacitación' : 'Nueva capacitación'}
              </h2>
              <p className="mt-1 text-sm text-ds-text-secondary">
                {editando
                  ? 'Corrige el título, la descripción, la categoría o la duración.'
                  : 'Todos los campos son obligatorios. Se guardará como Borrador.'}
              </p>
            </div>
          </div>
          <fieldset disabled={guardando} className="grid gap-5 md:grid-cols-2">
            {(editando ? CAMPOS_EDITABLES : (Object.keys(inicial) as Campo[])).map((campo) => (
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
                setEditando(null)
                setPropuesta(undefined)
                setDatos(inicial)
                setErrores({})
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" cargando={guardando}>
              {editando ? 'Guardar cambios' : asistida ? 'Guardar borrador' : 'Crear'}
            </Button>
          </div>
        </form>
      )}
      {!cargando && items.length > 0 && (
        <FiltroPastillas<'TODAS' | EstadoCapacitacion>
          etiqueta="Filtrar por estado"
          valor={filtro}
          onCambiar={setFiltro}
          opciones={[
            { valor: 'TODAS', etiqueta: 'Todas', cantidad: items.length },
            ...(Object.keys(ESTADO_CAPACITACION) as EstadoCapacitacion[]).map((e) => ({
              valor: e,
              etiqueta: ESTADO_CAPACITACION[e].etiqueta,
              cantidad: items.filter((i) => i.estado === e).length,
            })),
          ]}
        />
      )}
      <section
        aria-label="Listado de capacitaciones"
        className="overflow-hidden rounded-ds-card bg-ds-surface"
      >
        <div className="px-6 pb-3 pt-6">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ds-text">
            Listado de capacitaciones
          </h2>
        </div>
        {cargando ? (
          <p role="status" className="px-6 pb-8 text-ds-text-secondary">
            Cargando capacitaciones…
          </p>
        ) : !visibles.length ? (
          <EmptyState
            icono={<BookOpen />}
            titulo={
              items.length
                ? 'No hay capacitaciones en este estado'
                : 'Todavía no hay capacitaciones'
            }
            descripcion={
              items.length
                ? 'Cambia el filtro para ver las demás.'
                : 'Crea la primera para empezar a preparar su contenido.'
            }
          />
        ) : (
          <div className="apollo-table-viewport mx-3 mb-3 overflow-x-auto">
            <table
              className={`apollo-table w-full ${administrador ? 'min-w-[960px]' : 'min-w-[820px]'} border-collapse text-left text-sm`}
            >
              <thead>
                <tr>
                  {[
                    'Capacitación',
                    ...(administrador ? ['Creada por'] : []),
                    'Duración',
                    'Nota mínima',
                    'Intentos',
                    'Estado',
                  ].map((t) => (
                    <th key={t} scope="col" className="h-12 px-4 text-[13px]">
                      {t}
                    </th>
                  ))}
                  <th scope="col" className="h-12 px-4 text-[13px]">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((item) => {
                  const base =
                    (sesion.role === 'SUPERVISOR' ? '/supervisor' : '/admin') +
                    '/capacitaciones/' +
                    item.id
                  return (
                    <tr key={item.id} className="text-ds-text">
                      <td className="px-4 py-3">
                        <a
                          href={`${base}/capsulas`}
                          onClick={abrirEnAplicacion}
                          className="flex items-center gap-3.5"
                        >
                          <Mosaico>
                            <BookOpen />
                          </Mosaico>
                          <span className="min-w-0">
                            <span className="block max-w-[24rem] break-words font-semibold hover:underline">
                              {item.titulo}
                            </span>
                            <span className="block text-[12px] text-ds-text-secondary">
                              {item.categoria}
                            </span>
                          </span>
                        </a>
                      </td>
                      {administrador && (
                        <td className="px-4 py-3">
                          {item.creadoPor ? (
                            <>
                              <span className="block whitespace-nowrap">
                                {item.creadoPor.nombres} {item.creadoPor.apellidos}
                              </span>
                              <span className="block text-[12px] text-ds-text-secondary">
                                {item.creadoPor.rol === 'SUPERVISOR'
                                  ? 'Supervisor'
                                  : 'Administrador'}
                              </span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-4 py-3">{item.duracionMinutos} min</td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold">
                        {item.notaMinima} / 20
                      </td>
                      <td className="px-4 py-3">{item.intentos}</td>
                      <td className="px-4 py-3">
                        <EstadoCapacitacionBadge estado={item.estado} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <ActionMenu
                          etiqueta={`Acciones de ${item.titulo}`}
                          acciones={[
                            ...(EDITABLE_ESTADOS.includes(item.estado)
                              ? [
                                  {
                                    etiqueta: 'Editar datos',
                                    icono: <Pencil />,
                                    onSeleccionar: () => {
                                      setEditando(item)
                                      setDatos({
                                        ...inicial,
                                        titulo: item.titulo,
                                        descripcion: item.descripcion,
                                        categoria: item.categoria,
                                        duracionMinutos: String(item.duracionMinutos),
                                      })
                                      setErrores({})
                                      setError('')
                                      setExito('')
                                      setAbierto(true)
                                      requestAnimationFrame(() =>
                                        formulario.current?.scrollIntoView({ behavior: 'smooth' }),
                                      )
                                    },
                                  },
                                ]
                              : [
                                  {
                                    etiqueta: 'Editar datos',
                                    icono: <Pencil />,
                                    deshabilitada: motivoEdicionCurso(item.estado, sesion.role),
                                    onSeleccionar: () => undefined,
                                  },
                                ]),
                            {
                              etiqueta: 'Configuración',
                              icono: <Settings />,
                              onSeleccionar: () => navegarEnAplicacion(`${base}/revision`),
                            },
                            {
                              etiqueta: 'Material',
                              icono: <FileUp />,
                              onSeleccionar: () => navegarEnAplicacion(`${base}/materiales`),
                            },
                            {
                              etiqueta: 'Cápsulas',
                              icono: <Layers />,
                              onSeleccionar: () => navegarEnAplicacion(`${base}/capsulas`),
                            },
                            {
                              etiqueta: 'Preguntas',
                              icono: <CircleHelp />,
                              onSeleccionar: () => navegarEnAplicacion(`${base}/preguntas`),
                            },
                            {
                              etiqueta: 'Recorrido',
                              icono: <Eye />,
                              onSeleccionar: () => navegarEnAplicacion(`${base}/recorrido`),
                            },
                            {
                              etiqueta: 'Vista previa del curso',
                              icono: <Play />,
                              onSeleccionar: () => navegarEnAplicacion(`${base}/vista-previa`),
                            },
                            ...(sesion.role === 'ADMINISTRADOR_EMPRESA' &&
                            item.estado === 'PUBLISHED'
                              ? [
                                  {
                                    etiqueta: 'Resultados',
                                    icono: <BarChart3 />,
                                    onSeleccionar: () => navegarEnAplicacion(`${base}/resultados`),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminLayout>
  )
}
