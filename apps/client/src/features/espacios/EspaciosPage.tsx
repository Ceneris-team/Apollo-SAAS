import { useEffect, useState, type ReactNode } from 'react'
import { Building2, Download, FileText, MapPin, Users } from 'lucide-react'
import type { CatalogoItemDto } from '@apollo/shared/src/dtos/usuario.dto'
import {
  ETIQUETA_ESTADO_FORMACION,
  type FilaReporteFormacionDto,
} from '@apollo/shared/src/dtos/reporte-formacion.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { Button } from '../../shared/components/ui/Button'
import { EmptyState, PageHeader, StatCard } from '../../shared/components/ui/DataDisplay'
import { Alerta, Field, Select } from '../../shared/components/ui/Field'
import { apiFetch } from '../../shared/lib/sesion'
import { esAccesoDenegado, leerRespuesta } from '../../shared/lib/respuestaApi'
import { listarCatalogo } from '../admin/usuarios/usuariosApi'
import { ResumenSemanalPanel } from './ResumenSemanalPanel'

type Pagina<T> = { items: T[]; pagina: number; siguiente: boolean }
/** HU-12: sede y área que limitan los reportes del supervisor (null para el administrador). */
type AlcanceReporte = { sede: string | null; area: string | null } | null
type Miembro = {
  id: string
  nombres: string
  apellidos: string
  activo: boolean
  dni: string | null
  puesto: { nombre: string } | null
}
type Equipo = Pagina<Miembro> & { activos: number; total: number }
type Archivo = { id: string; nombre: string; bytes: number; capacitacion: { titulo: string } }
type Avance = FilaReporteFormacionDto
type Curso = { id: string; titulo: string; categoria: string; notaMinima: number }

function usePagina<T>(ruta: string, filtros = '') {
  const [pagina, setPagina] = useState(1)
  const [revision, setRevision] = useState(0)
  const [resultado, setResultado] = useState<{ datos?: T; error?: unknown; clave: string }>()
  const url = `/api/espacios/${ruta}?pagina=${pagina}${filtros}`
  const clave = `${url}:${revision}`

  useEffect(() => {
    const control = new AbortController()
    apiFetch(url, { signal: control.signal })
      .then(leerRespuesta<T>)
      .then((datos) => {
        if (!control.signal.aborted) setResultado({ datos, clave })
      })
      .catch((error: unknown) => {
        if (!control.signal.aborted) setResultado({ error, clave })
      })
    return () => control.abort()
  }, [clave, url])

  return {
    ...(resultado?.clave === clave ? resultado : undefined),
    setPagina,
    recargar: () => setRevision((n) => n + 1),
  }
}

function Listado<T extends { id: string }>({
  datos,
  error,
  recargar,
  setPagina,
  vacio,
  fila,
}: {
  datos?: Pagina<T>
  error?: unknown
  recargar: () => void
  setPagina: (n: number) => void
  vacio: string
  fila: (item: T) => ReactNode
}) {
  if (error)
    return (
      <Alerta>
        {esAccesoDenegado(error) ? (
          'Tu cuenta no tiene acceso a estos datos. Si eres supervisor, verifica que tengas una sede o un área asignada.'
        ) : (
          <>
            No se pudieron cargar los datos.{' '}
            <button type="button" className="font-medium underline" onClick={recargar}>
              Reintentar
            </button>
          </>
        )}
      </Alerta>
    )
  if (!datos)
    return (
      <p role="status" className="text-sm text-ds-text-secondary">
        Cargando…
      </p>
    )
  return (
    <section aria-label="Resultados" className="overflow-hidden rounded-ds-card bg-ds-surface">
      {datos.items.length ? (
        <ul className="divide-y divide-ds-border">
          {datos.items.map((item) => (
            <li key={item.id} className="min-w-0 px-4 py-4 sm:px-5">
              {fila(item)}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState titulo={vacio} />
      )}
      {(datos.pagina > 1 || datos.siguiente) && (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-ds-border px-4 py-3">
          <Button
            variante="outline"
            disabled={datos.pagina === 1}
            onClick={() => setPagina(datos.pagina - 1)}
          >
            Anterior
          </Button>
          <span className="text-sm">Página {datos.pagina}</span>
          <Button
            variante="outline"
            disabled={!datos.siguiente}
            onClick={() => setPagina(datos.pagina + 1)}
          >
            Siguiente
          </Button>
        </div>
      )}
    </section>
  )
}

export function EquipoPage({ inicio = false }: { inicio?: boolean }) {
  const listado = usePagina<Equipo>('equipo')
  return (
    <AdminLayout rol="SUPERVISOR" modulo={inicio ? 'Inicio' : 'Mi equipo'}>
      <PageHeader
        titulo={inicio ? 'Inicio de supervisión' : 'Mi equipo'}
        descripcion="Trabajadores de la sede o el área que tienes asignada."
      />
      {listado.datos && (
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard
            destacada
            etiqueta="Trabajadores"
            valor={listado.datos.total}
            icono={<Users />}
          />
          <StatCard etiqueta="Activos" valor={listado.datos.activos} icono={<Users />} />
        </div>
      )}
      {inicio && (
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <a href="/supervisor/equipo">Ver mi equipo</a>
          </Button>
          <Button asChild variante="outline">
            <a href="/supervisor/reportes">Ver reportes</a>
          </Button>
        </div>
      )}
      <Listado
        {...listado}
        vacio="No hay trabajadores en la sede o el área que tienes asignada"
        fila={(miembro) => (
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="break-words font-semibold">
                {miembro.nombres} {miembro.apellidos}
              </p>
              <p className="text-sm text-ds-text-secondary">
                {miembro.puesto?.nombre ?? 'Sin puesto'}
              </p>
              {miembro.dni && <p className="text-sm text-ds-text-secondary">DNI {miembro.dni}</p>}
            </div>
            <span className="text-sm text-ds-text-secondary">
              {miembro.activo ? 'Activo' : 'Inactivo'}
            </span>
          </div>
        )}
      />
    </AdminLayout>
  )
}

function SeguimientoPage() {
  const listado = usePagina<Pagina<Curso>>('capacitaciones-equipo')
  return (
    <AdminLayout rol="SUPERVISOR" modulo="Capacitaciones">
      <PageHeader
        titulo="Capacitaciones de mi equipo"
        descripcion="Cursos publicados asignados a los puestos de tu equipo."
        accion={
          <Button variante="outline" asChild>
            <a href="/supervisor/reportes">Ver avance</a>
          </Button>
        }
      />
      <Listado
        {...listado}
        vacio="Tu equipo aún no tiene capacitaciones asignadas"
        fila={(curso) => (
          <>
            <p className="font-semibold">{curso.titulo}</p>
            <p className="text-sm text-ds-text-secondary">
              {curso.categoria} · Nota mínima {curso.notaMinima}/20
            </p>
          </>
        )}
      />
      <p className="text-sm text-ds-text-secondary">
        Las asignaciones se registran por puesto. La asignación exclusiva a tu sede y área aún está
        pendiente.
      </p>
    </AdminLayout>
  )
}

function Avances({ rol }: { rol: 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA' }) {
  const [sedes, setSedes] = useState<CatalogoItemDto[]>([])
  const [areas, setAreas] = useState<CatalogoItemDto[]>([])
  const [errorCatalogo, setErrorCatalogo] = useState(false)
  const [sedeId, setSede] = useState('')
  const [areaId, setArea] = useState('')
  const [soloVencidas, setSoloVencidas] = useState(false)
  const [descargando, setDescargando] = useState(false)
  const [errorDescarga, setErrorDescarga] = useState(false)
  const filtros = new URLSearchParams({
    ...(sedeId && { sedeId }),
    ...(areaId && { areaId }),
    ...(soloVencidas && { estado: 'VENCIDA' }),
  }).toString()
  const listado = usePagina<Pagina<Avance> & { alcance?: AlcanceReporte }>(
    'reportes',
    filtros ? `&${filtros}` : '',
  )
  const limite = listado.datos?.alcance ?? null
  const sinAlcance = !!limite && !limite.sede && !limite.area
  const administrador = rol === 'ADMINISTRADOR_EMPRESA'

  async function descargarReporte() {
    setDescargando(true)
    setErrorDescarga(false)
    try {
      const consulta = new URLSearchParams({
        pagina: String(listado.datos?.pagina ?? 1),
        ...(sedeId && { sedeId }),
        ...(areaId && { areaId }),
        ...(soloVencidas && { estado: 'VENCIDA' }),
      })
      const respuesta = await apiFetch(`/api/espacios/reportes/pdf?${consulta}`)
      if (!respuesta.ok) throw new Error('No se pudo generar el reporte.')
      const archivo = await respuesta.blob()
      const url = URL.createObjectURL(archivo)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = `reporte-formacion-pagina-${listado.datos?.pagina ?? 1}.pdf`
      document.body.append(enlace)
      enlace.click()
      enlace.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setErrorDescarga(true)
    } finally {
      setDescargando(false)
    }
  }

  useEffect(() => {
    if (!administrador) return
    let activo = true
    Promise.all([listarCatalogo('sedes'), listarCatalogo('areas')])
      .then(([sedes, areas]) => {
        if (!activo) return
        setSedes(sedes)
        setAreas(areas)
      })
      .catch(() => {
        if (activo) setErrorCatalogo(true)
      })
    return () => {
      activo = false
    }
  }, [administrador])

  return (
    <AdminLayout rol={rol} modulo="Reportes">
      <PageHeader
        titulo="Reportes de formación"
        descripcion={
          administrador
            ? 'Avance y notas por capacitación dentro de tu empresa.'
            : 'Avance y notas de los trabajadores a tu cargo.'
        }
        accion={
          <Button
            variante="outline"
            disabled={!listado.datos || descargando || sinAlcance}
            onClick={() => void descargarReporte()}
          >
            <Download size={17} aria-hidden />
            {descargando ? 'Preparando…' : 'Descargar Reporte'}
          </Button>
        }
      />
      {errorDescarga && <Alerta>No se pudo generar el PDF del reporte. Inténtalo de nuevo.</Alerta>}
      {/* HU-12 (CA3): el supervisor no elige filtros; ve fijo a quién incluye el reporte. */}
      {limite && !sinAlcance && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-ds-text-secondary">
          <span>Incluye solo a los trabajadores de</span>
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ds-surface px-3 font-medium text-ds-text">
            <MapPin aria-hidden className="size-4 text-ds-text-secondary" />
            {[limite.sede && `Sede ${limite.sede}`, limite.area && `Área ${limite.area}`]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </p>
      )}
      {administrador &&
        (errorCatalogo ? (
          <Alerta>No se pudieron cargar los filtros de sede y área.</Alerta>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="reporte-sede" label="Sede">
              <Select
                id="reporte-sede"
                value={sedeId}
                onChange={(e) => {
                  setSede(e.target.value)
                  listado.setPagina(1)
                }}
              >
                <option value="">Todas las sedes</option>
                {sedes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="reporte-area" label="Área">
              <Select
                id="reporte-area"
                value={areaId}
                onChange={(e) => {
                  setArea(e.target.value)
                  listado.setPagina(1)
                }}
              >
                <option value="">Todas las áreas</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ))}
      {sinAlcance ? (
        <section className="rounded-ds-card bg-ds-surface">
          <EmptyState
            icono={<MapPin />}
            titulo="Aún no tienes una sede ni un área asignadas"
            descripcion="Pide al administrador de tu empresa que te las asigne para ver el avance de tu equipo."
          />
        </section>
      ) : (
        <>
          <Field id="reporte-estado" label="Estado del plazo">
            <Select
              id="reporte-estado"
              value={soloVencidas ? 'VENCIDA' : ''}
              onChange={(e) => {
                setSoloVencidas(e.target.value === 'VENCIDA')
                listado.setPagina(1)
              }}
            >
              <option value="">Todas las capacitaciones</option>
              <option value="VENCIDA">Solo vencidas</option>
            </Select>
          </Field>
          <Listado
            {...listado}
            vacio={
              soloVencidas
                ? 'No hay capacitaciones vencidas'
                : 'Aún no hay capacitaciones asignadas ni avances registrados'
            }
            fila={(avance) => (
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,16rem)] sm:items-center">
                <div>
                  <p className="break-words font-semibold">{avance.capacitacion}</p>
                  <p className="text-sm text-ds-text-secondary">
                    {[avance.trabajador, avance.sede, avance.area].filter(Boolean).join(' · ')}
                  </p>
                  {avance.fechaLimite && (
                    <p className="text-sm text-ds-text-secondary">
                      Fecha límite: {avance.fechaLimite.split('-').reverse().join('/')}
                    </p>
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span>
                      {avance.nota === null ? 'Sin nota' : `${avance.nota}/20`}
                      {' · '}
                      {ETIQUETA_ESTADO_FORMACION[avance.estado]}
                    </span>
                    <strong>{avance.avance}%</strong>
                  </div>
                  {avance.urgencia === 'VENCIDA' && (
                    <p className="mb-1 text-sm font-semibold text-ds-danger">
                      Vencida · {Math.abs(avance.diasRestantes ?? 0)}{' '}
                      {avance.diasRestantes === -1 ? 'día' : 'días'} de retraso
                    </p>
                  )}
                  <progress
                    className="h-2 w-full accent-ds-accent"
                    aria-label={`Avance de ${avance.trabajador} en ${avance.capacitacion}`}
                    max={100}
                    value={avance.avance}
                  />
                </div>
              </div>
            )}
          />
        </>
      )}
      {!sinAlcance && (
        <p className="text-sm text-ds-text-secondary">
          Puedes descargar el reporte de esta página en PDF. Los certificados oficiales se emiten en
          PDF con un QR de verificación.
        </p>
      )}
      <ResumenSemanalPanel rol={rol} />
    </AdminLayout>
  )
}

export function ReportesPage({
  rol,
  capacitaciones = false,
}: {
  rol: 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'
  capacitaciones?: boolean
}) {
  return capacitaciones ? <SeguimientoPage /> : <Avances rol={rol} />
}

export function ArchivosEquipoPage() {
  const listado = usePagina<Pagina<Archivo>>('archivos-equipo')
  return (
    <AdminLayout rol="SUPERVISOR" modulo="Archivos">
      <PageHeader
        titulo="Archivos del equipo"
        descripcion="Materiales disponibles de los cursos asignados a tu equipo."
      />
      <Listado
        {...listado}
        vacio="No hay archivos disponibles para tu equipo"
        fila={(archivo) => (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <FileText className="size-5 shrink-0 text-ds-accent" aria-hidden />
              <div className="min-w-0">
                <p className="break-words font-semibold">{archivo.nombre}</p>
                <p className="text-sm text-ds-text-secondary">
                  {archivo.capacitacion.titulo} ·{' '}
                  {(archivo.bytes / 1024).toLocaleString('es-PE', { maximumFractionDigits: 1 })} KB
                </p>
              </div>
            </div>
            <Button asChild variante="outline">
              <a
                href={`/api/espacios/archivos-equipo/${archivo.id}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ${archivo.nombre} en otra pestaña`}
              >
                Abrir archivo
              </a>
            </Button>
          </div>
        )}
      />
    </AdminLayout>
  )
}

export function SuperadminInicio() {
  return (
    <AdminLayout rol="SUPERADMIN" modulo="Inicio">
      <PageHeader
        titulo="Administración de la plataforma"
        descripcion="Gestiona las empresas, sus planes y los límites de uso de Apollo."
      />
      <section className="apollo-destacada flex flex-wrap items-center gap-5 rounded-ds-card p-6 sm:p-7">
        <span aria-hidden className="grid size-14 place-items-center rounded-[18px] bg-white/10">
          <Building2 className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[20px] font-semibold tracking-[-0.015em]">Empresas</p>
          <p className="mt-0.5 text-[14px] text-strong-muted">
            Planes, límites de uso, tema de marca y administradores de cada empresa.
          </p>
        </div>
        <a
          href="/superadmin/empresas"
          className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-strong hover:bg-ds-accent-subtle"
        >
          Gestionar empresas
        </a>
      </section>
    </AdminLayout>
  )
}
