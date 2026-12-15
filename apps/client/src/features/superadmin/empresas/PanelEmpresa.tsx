import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CircleCheck, CircleX, Pencil, RotateCcw } from 'lucide-react'
import type { EmpresaListadoDto } from '@apollo/shared/src/dtos/empresa.dto'
import type { UsuarioListadoDto } from '@apollo/shared/src/dtos/usuario.dto'
import { EditarUsuarioModal } from '../../admin/usuarios/EditarUsuarioModal'
import { ReactivarCursoModal } from '../../admin/capacitaciones/ReactivarCursoModal'
import { ConfiguracionCertificado } from '../../firmas/ConfiguracionCertificado'
import { Modal } from '../../../shared/components/ui/Modal'
import { ActionMenu } from '../../../shared/components/ui/ActionMenu'
import { Button } from '../../../shared/components/ui/Button'
import {
  DataPanel,
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  StatusBadge,
} from '../../../shared/components/ui/DataDisplay'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta } from '../../../shared/components/ui/Field'
import { claseCelda, claseFila } from '../../../shared/components/ui/estilos'
import { notify } from '../../../shared/lib/toast'
import {
  cambiarActivoUsuarioEmpresa,
  editarUsuarioEmpresa,
  listarCapacitacionesEmpresa,
  listarUsuariosEmpresa,
} from './empresasApi'

const ROLES = {
  ADMINISTRADOR_EMPRESA: 'Administrador',
  SUPERVISOR: 'Supervisor',
  TRABAJADOR: 'Trabajador',
}
const ESTADOS = {
  DRAFT: 'Borrador',
  IN_REVIEW: 'En revisión',
  OBSERVED: 'Observada',
  APPROVED: 'Aprobada',
  PUBLISHED: 'Publicada',
}

const COLUMNAS_USUARIOS = [
  { titulo: 'Nombre / usuario' },
  { titulo: 'Documento' },
  { titulo: 'Rol' },
  { titulo: 'Estado' },
  { titulo: 'Acciones', className: 'text-right' },
]
const COLUMNAS_CAPACITACIONES = [
  { titulo: 'Título' },
  { titulo: 'Categoría' },
  { titulo: 'Duración' },
  { titulo: 'Estado' },
  { titulo: 'Acciones', className: 'text-right' },
]

type Seccion = 'usuarios' | 'capacitaciones'
type Resultado =
  | { seccion: 'usuarios'; datos: Awaited<ReturnType<typeof listarUsuariosEmpresa>> }
  | { seccion: 'capacitaciones'; datos: Awaited<ReturnType<typeof listarCapacitacionesEmpresa>> }

export function PanelEmpresa({
  empresa,
  volver,
}: {
  empresa: EmpresaListadoDto
  volver: () => void
}) {
  const [seccion, setSeccion] = useState<Seccion>('usuarios')
  const [pagina, setPagina] = useState(1)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)
  const [paraEditar, setParaEditar] = useState<UsuarioListadoDto | null>(null)
  const [cursoParaReactivar, setCursoParaReactivar] = useState<{ id: string; titulo: string }>()
  const [cursoParaConfigurar, setCursoParaConfigurar] = useState<{ id: string; titulo: string }>()
  const [paraCambiarEstado, setParaCambiarEstado] = useState<UsuarioListadoDto | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)
  const enviando = useRef(false)

  useEffect(() => {
    const peticion = new AbortController()
    async function cargar() {
      try {
        const nuevo: Resultado =
          seccion === 'usuarios'
            ? { seccion, datos: await listarUsuariosEmpresa(empresa.id, pagina, peticion.signal) }
            : {
                seccion,
                datos: await listarCapacitacionesEmpresa(empresa.id, pagina, peticion.signal),
              }
        if (!peticion.signal.aborted) setResultado(nuevo)
      } catch (err) {
        if (!peticion.signal.aborted)
          setError(err instanceof Error ? err.message : 'No se pudo cargar el listado')
      }
    }
    void cargar()
    return () => peticion.abort()
  }, [empresa.id, intento, pagina, seccion])

  function abrirSeccion(nueva: Seccion) {
    if (nueva === seccion) return
    setResultado(null)
    setError(null)
    setPagina(1)
    setSeccion(nueva)
  }

  function actualizarUsuario(usuario: UsuarioListadoDto) {
    setResultado((actual) =>
      actual?.seccion === 'usuarios'
        ? {
            ...actual,
            datos: {
              ...actual.datos,
              items: actual.datos.items.map((item) => (item.id === usuario.id ? usuario : item)),
            },
          }
        : actual,
    )
  }

  async function confirmarEstado() {
    if (!paraCambiarEstado || enviando.current) return
    enviando.current = true
    setGuardando(true)
    setErrorAccion(null)
    try {
      const usuario = await cambiarActivoUsuarioEmpresa(
        empresa.id,
        paraCambiarEstado.id,
        !paraCambiarEstado.activo,
      )
      actualizarUsuario(usuario)
      setParaCambiarEstado(null)
      notify.success(usuario.activo ? 'Usuario reactivado' : 'Usuario desactivado')
    } catch (err) {
      setErrorAccion(err instanceof Error ? err.message : 'No se pudo cambiar el estado')
    } finally {
      enviando.current = false
      setGuardando(false)
    }
  }

  const titulo = seccion === 'usuarios' ? 'Usuarios' : 'Capacitaciones'
  const cargando = !resultado && !error
  return (
    <>
      <PageHeader
        titulo={empresa.razonSocial}
        migas={[{ etiqueta: 'Empresas', href: '/superadmin/empresas' }]}
        descripcion={`RUC ${empresa.ruc}`}
        accion={
          <Button variante="secondary" onClick={volver}>
            <ArrowLeft aria-hidden /> Volver a empresas
          </Button>
        }
      />
      <DataPanel
        titulo={titulo}
        contador={resultado?.datos.total.toLocaleString('es-PE')}
        toolbar={
          <div className="flex flex-wrap gap-2" role="group" aria-label="Contenido de la empresa">
            <Button
              variante={seccion === 'usuarios' ? 'primary' : 'secondary'}
              aria-pressed={seccion === 'usuarios'}
              onClick={() => abrirSeccion('usuarios')}
            >
              Usuarios
            </Button>
            <Button
              variante={seccion === 'capacitaciones' ? 'primary' : 'secondary'}
              aria-pressed={seccion === 'capacitaciones'}
              onClick={() => abrirSeccion('capacitaciones')}
            >
              Capacitaciones
            </Button>
          </div>
        }
        pie={
          resultado && resultado.datos.paginas > 1 ? (
            <Pagination
              pagina={pagina}
              paginas={resultado.datos.paginas}
              onPagina={(n) => {
                setResultado(null)
                setPagina(n)
              }}
            />
          ) : undefined
        }
      >
        <DataTable
          etiqueta={titulo}
          columnas={seccion === 'usuarios' ? COLUMNAS_USUARIOS : COLUMNAS_CAPACITACIONES}
          ocupada={cargando}
          estado={
            error ? (
              <div className="mx-5 mb-4 flex flex-col items-start gap-3">
                <Alerta>{error}</Alerta>
                <Button
                  variante="secondary"
                  onClick={() => {
                    setError(null)
                    setIntento((n) => n + 1)
                  }}
                >
                  Reintentar
                </Button>
              </div>
            ) : cargando ? (
              <p role="status" className="mx-5 mb-4 text-ds-text-secondary">
                Cargando…
              </p>
            ) : resultado.datos.total === 0 ? (
              <EmptyState titulo={`No hay ${titulo.toLowerCase()} en esta empresa`} />
            ) : undefined
          }
        >
          {resultado?.seccion === 'usuarios' &&
            resultado.datos.items.map((usuario) => (
              <tr key={usuario.id} className={claseFila}>
                <td className={claseCelda}>
                  <span className="block font-medium">
                    {usuario.nombres} {usuario.apellidos}
                  </span>
                  <span className="text-ds-text-secondary">@{usuario.usuario}</span>
                </td>
                <td className={claseCelda}>
                  {usuario.numeroDocumento
                    ? [usuario.tipoDocumento, usuario.numeroDocumento].filter(Boolean).join(' ')
                    : '—'}
                </td>
                <td className={claseCelda}>{ROLES[usuario.rol]}</td>
                <td className={claseCelda}>
                  <StatusBadge activo={usuario.activo}>
                    {usuario.activo ? 'Activo' : 'Inactivo'}
                  </StatusBadge>
                </td>
                <td className={`${claseCelda} text-right`}>
                  <ActionMenu
                    etiqueta={`Acciones para ${usuario.nombres} ${usuario.apellidos}`}
                    acciones={[
                      {
                        etiqueta: 'Editar datos',
                        icono: <Pencil />,
                        onSeleccionar: () => setParaEditar(usuario),
                      },
                      {
                        etiqueta: usuario.activo ? 'Desactivar usuario' : 'Reactivar usuario',
                        icono: usuario.activo ? <CircleX /> : <CircleCheck />,
                        destructiva: usuario.activo,
                        onSeleccionar: () => {
                          setErrorAccion(null)
                          setParaCambiarEstado(usuario)
                        },
                      },
                    ]}
                  />
                </td>
              </tr>
            ))}
          {resultado?.seccion === 'capacitaciones' &&
            resultado.datos.items.map((curso) => (
              <tr key={curso.id} className={claseFila}>
                <td className={claseCelda}>{curso.titulo}</td>
                <td className={claseCelda}>{curso.categoria}</td>
                <td className={claseCelda}>{curso.duracionMinutos} min</td>
                <td className={claseCelda}>{ESTADOS[curso.estado]}</td>
                <td className={`${claseCelda} text-right`}>
                  <Button variante="outline" onClick={() => setCursoParaConfigurar(curso)}>
                    Configuración
                  </Button>
                  {curso.estado === 'PUBLISHED' && (
                    <Button variante="outline" onClick={() => setCursoParaReactivar(curso)}>
                      <RotateCcw /> Reactivar curso
                    </Button>
                  )}
                </td>
              </tr>
            ))}
        </DataTable>
      </DataPanel>
      {cursoParaConfigurar && (
        <Modal
          abierto
          titulo="Configuración del curso"
          subtitulo={cursoParaConfigurar.titulo}
          ancho={520}
          onCerrar={() => setCursoParaConfigurar(undefined)}
        >
          <ConfiguracionCertificado cursoId={cursoParaConfigurar.id} empresaId={empresa.id} />
        </Modal>
      )}
      {cursoParaReactivar && (
        <ReactivarCursoModal
          curso={cursoParaReactivar}
          empresaId={empresa.id}
          onCerrar={() => setCursoParaReactivar(undefined)}
        />
      )}
      {paraEditar && (
        <EditarUsuarioModal
          usuario={paraEditar}
          guardar={(datos) => editarUsuarioEmpresa(empresa.id, paraEditar.id, datos)}
          onCerrar={() => setParaEditar(null)}
          onGuardado={(usuario) => {
            actualizarUsuario(usuario)
            setParaEditar(null)
            notify.success('Datos del usuario actualizados')
          }}
        />
      )}
      <ConfirmDialog
        abierto={!!paraCambiarEstado}
        titulo={paraCambiarEstado?.activo ? 'Desactivar usuario' : 'Reactivar usuario'}
        textoConfirmar={paraCambiarEstado?.activo ? 'Desactivar' : 'Reactivar'}
        destructiva={paraCambiarEstado?.activo}
        cargando={guardando}
        error={errorAccion}
        onCerrar={() => setParaCambiarEstado(null)}
        onConfirmar={() => void confirmarEstado()}
      >
        {paraCambiarEstado && (
          <p>
            <strong>@{paraCambiarEstado.usuario}</strong>{' '}
            {paraCambiarEstado.activo
              ? 'perderá el acceso a la plataforma. Se conservará su historial.'
              : 'recuperará el acceso a su cuenta.'}
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}
