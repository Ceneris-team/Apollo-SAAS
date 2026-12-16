import { useQuery } from '@tanstack/react-query'
import { Eye, RefreshCw, ScanFace, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { Button } from '../../shared/components/ui/Button'
import {
  Avatar,
  DataPanel,
  DataTable,
  EmptyState,
  FiltroPastillas,
  PageHeader,
  Pagination,
} from '../../shared/components/ui/DataDisplay'
import { claseCelda, claseControl, claseFila, iniciales } from '../../shared/components/ui/estilos'
import { cn } from '../../shared/lib/cn'
import { Documento, EstadoSolicitud, Fecha } from './DatosVerificacion'
import { RevisionIdentidadModal } from './RevisionIdentidadModal'
import {
  listarVerificaciones,
  mensajeError,
  type Estado,
  type Solicitud,
} from './verificacionesApi'

const columnas = [
  { titulo: 'Trabajador' },
  { titulo: 'Documento', className: 'hidden lg:table-cell' },
  { titulo: 'Sede', className: 'hidden lg:table-cell' },
  { titulo: 'Fecha de carga', className: 'hidden lg:table-cell' },
  { titulo: 'Estado', className: 'hidden lg:table-cell' },
  { titulo: 'Acción', oculto: true },
]
const filtros: { valor: Estado | ''; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todas' },
  { valor: 'PENDIENTE', etiqueta: 'Pendientes' },
  { valor: 'APROBADA', etiqueta: 'Aprobadas' },
  { valor: 'RECHAZADA', etiqueta: 'Rechazadas' },
]

function Fila({ item, abrir }: { item: Solicitud; abrir: () => void }) {
  const nombre = item.nombres + ' ' + item.apellidos
  const pendiente = item.estado === 'PENDIENTE' && !item.requiereNuevoEnvio
  const accion = pendiente ? 'Revisar' : 'Ver detalle'
  const sede = item.sede?.nombre ?? 'Sin sede'
  const celdaGrande = cn(claseCelda, 'hidden lg:table-cell')
  return (
    <tr className={claseFila}>
      <td className={cn(claseCelda, 'max-lg:px-2')}>
        <div className="flex items-center gap-3">
          <span className="hidden sm:block">
            <Avatar texto={iniciales(item.nombres, item.apellidos)} semilla={item.usuarioId} />
          </span>
          <div className="min-w-0">
            <p className="font-semibold [overflow-wrap:anywhere]">{nombre}</p>
            <div className="mt-1 grid justify-items-start gap-1 text-ds-text-secondary lg:hidden">
              <p>
                <Documento solicitud={item} /> · {sede}
              </p>
              <Fecha valor={item.enviadoEn} />
              <EstadoSolicitud estado={item.estado} requiereNuevoEnvio={item.requiereNuevoEnvio} />
            </div>
          </div>
        </div>
      </td>
      <td className={cn(celdaGrande, 'whitespace-nowrap')}>
        <Documento solicitud={item} />
      </td>
      <td className={celdaGrande}>{sede}</td>
      <td className={celdaGrande}>
        <Fecha valor={item.enviadoEn} />
      </td>
      <td className={celdaGrande}>
        <EstadoSolicitud estado={item.estado} requiereNuevoEnvio={item.requiereNuevoEnvio} />
      </td>
      <td className={cn(claseCelda, 'text-right max-lg:px-1')}>
        <Button
          variante={pendiente ? 'outline' : 'ghost'}
          className="whitespace-nowrap px-3"
          aria-label={accion + (pendiente ? ' solicitud de ' : ' de ') + nombre}
          onClick={abrir}
        >
          <Eye className="hidden sm:block" aria-hidden />
          {accion}
        </Button>
      </td>
    </tr>
  )
}

export function VerificacionesPage({ rol }: { rol: 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR' }) {
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState<Estado | ''>('')
  const [pagina, setPagina] = useState(1)
  const [seleccion, setSeleccion] = useState<Solicitud | null>(null)
  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['verificaciones-identidad', rol, q, estado, pagina],
    queryFn: ({ signal }) => listarVerificaciones(q, estado, pagina, signal),
    retry: false,
    gcTime: 0,
  })

  function buscar(event: FormEvent) {
    event.preventDefault()
    const termino = texto.trim()
    if (q === termino && pagina === 1) void refetch()
    setQ(termino)
    setPagina(1)
  }

  function limpiar() {
    setTexto('')
    setQ('')
    setEstado('')
    setPagina(1)
  }

  function actualizar() {
    setSeleccion(null)
    if (pagina > 1 && data?.items.length === 1 && estado === 'PENDIENTE') {
      setPagina(pagina - 1)
    } else {
      void refetch()
    }
  }

  return (
    <AdminLayout rol={rol} modulo="Verificación de identidad">
      <PageHeader
        titulo="Verificación de identidad"
        descripcion={
          'Revisa el documento y la selfie de los trabajadores de tu ' +
          (rol === 'SUPERVISOR' ? 'sede.' : 'empresa.')
        }
        accion={
          <Button variante="outline" disabled={isFetching} onClick={() => void refetch()}>
            <RefreshCw aria-hidden className={isFetching ? 'animate-spin' : ''} />
            Actualizar
          </Button>
        }
      />
      <DataPanel
        titulo="Solicitudes de verificación"
        contador={
          isFetching
            ? 'Consultando…'
            : data && !error
              ? data.total + (data.total === 1 ? ' solicitud' : ' solicitudes')
              : undefined
        }
        toolbar={
          <div className="grid gap-4">
            <form className="flex flex-wrap items-center gap-2" role="search" onSubmit={buscar}>
              <div className="relative min-w-[min(100%,15rem)] flex-1">
                <Search
                  aria-hidden
                  className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ds-text-secondary"
                />
                <input
                  type="search"
                  className={cn(claseControl, 'pl-12')}
                  placeholder="Buscar por nombre o DNI"
                  aria-label="Buscar por nombre o DNI"
                  value={texto}
                  maxLength={100}
                  onChange={(event) => setTexto(event.target.value)}
                />
              </div>
              <Button type="submit">Buscar</Button>
              {(q || estado || texto) && (
                <Button variante="ghost" onClick={limpiar}>
                  Limpiar
                </Button>
              )}
            </form>
            <FiltroPastillas
              etiqueta="Estado de verificación"
              opciones={filtros}
              valor={estado}
              onCambiar={(valor) => {
                setEstado(valor)
                setPagina(1)
              }}
            />
          </div>
        }
        pie={
          data && !error && data.paginas > 1 ? (
            <>
              <span className="text-sm text-ds-text-secondary">
                Página {data.pagina} de {data.paginas}
              </span>
              <Pagination
                pagina={pagina}
                paginas={data.paginas}
                onPagina={setPagina}
                deshabilitada={isFetching}
              />
            </>
          ) : undefined
        }
      >
        {error ? (
          <EmptyState
            titulo="No se pudo cargar la bandeja"
            descripcion={mensajeError(error)}
            accion={
              <Button variante="outline" onClick={() => void refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : !data ? (
          <EmptyState titulo="Cargando solicitudes…" />
        ) : !data.items.length ? (
          <EmptyState
            icono={<ScanFace />}
            titulo={q || estado ? 'No hay coincidencias' : 'No hay solicitudes'}
            descripcion={
              q || estado
                ? 'Prueba con otro nombre, documento o estado.'
                : 'Aquí aparecerán los documentos enviados por los trabajadores.'
            }
            accion={
              pagina > 1 ? (
                <Button variante="outline" onClick={() => setPagina(1)}>
                  Volver a la primera página
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="max-lg:[&_table]:min-w-0">
            <DataTable
              etiqueta="Solicitudes de verificación"
              columnas={columnas}
              ocupada={isFetching}
            >
              {data.items.map((item) => (
                <Fila
                  key={item.usuarioId + item.version}
                  item={item}
                  abrir={() => setSeleccion(item)}
                />
              ))}
            </DataTable>
          </div>
        )}
      </DataPanel>
      {seleccion && (
        <RevisionIdentidadModal
          solicitud={seleccion}
          cerrar={() => setSeleccion(null)}
          actualizar={actualizar}
        />
      )}
    </AdminLayout>
  )
}
