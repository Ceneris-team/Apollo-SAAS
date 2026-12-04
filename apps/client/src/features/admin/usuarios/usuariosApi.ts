import type {
  BuscarUsuariosFiltros,
  BuscarUsuariosResponseDto,
  CatalogoItemDto,
  CrearUsuarioRequestDto,
  CrearUsuarioResponseDto,
  EditarUsuarioRequestDto,
  TipoCatalogo,
  UsuarioListadoDto,
} from '@apollo/shared/src/dtos/usuario.dto'
import type { ResultadoCargaDto } from '@apollo/shared/src/dtos/carga-usuarios.dto'
import type {
  CambiarPuestoRequestDto,
  HistorialPuestoDto,
  ResultadoCambioPuestoDto,
  VistaPreviaCambioPuestoDto,
} from '@apollo/shared/src/dtos/cambio-puesto.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import { leerRespuesta as leer } from '../../../shared/lib/respuestaApi'

const json = (cuerpo: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(cuerpo),
})

/** HU-10: búsqueda paginada; el API exige al menos un filtro. */
export async function buscarUsuarios(
  filtros: BuscarUsuariosFiltros,
  pagina: number,
  tamano = TAMANO_PAGINA,
) {
  const params = new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) })
  for (const [clave, valor] of Object.entries(filtros)) {
    if (typeof valor === 'string' && valor.trim()) params.set(clave, valor.trim())
  }
  return leer<BuscarUsuariosResponseDto>(await apiFetch(`/api/usuarios?${params}`))
}

export const TAMANO_PAGINA = 20

export async function sugerirUsuario(nombres: string, apellidos: string) {
  const params = new URLSearchParams({ nombres, apellidos })
  return (await leer<{ usuario: string }>(await apiFetch(`/api/usuarios/sugerir?${params}`)))
    .usuario
}

/** HU-08: indica si el nombre de usuario sigue libre en la empresa. */
export async function usuarioDisponible(usuario: string) {
  const params = new URLSearchParams({ usuario })
  return (await leer<{ disponible: boolean }>(await apiFetch(`/api/usuarios/disponible?${params}`)))
    .disponible
}

export type Homonimo = {
  usuario: string
  tipoDocumento: 'DNI' | 'CE'
  numeroDocumento: string
  activo: boolean
}

/** HU-08: usuarios de la empresa con los mismos nombres y apellidos (solo aviso). */
export async function buscarHomonimos(nombres: string, apellidos: string) {
  const params = new URLSearchParams({ nombres, apellidos })
  return (await leer<{ usuarios: Homonimo[] }>(await apiFetch(`/api/usuarios/homonimos?${params}`)))
    .usuarios
}

export async function crearUsuario(datos: CrearUsuarioRequestDto) {
  return leer<CrearUsuarioResponseDto>(await apiFetch('/api/usuarios', json(datos)))
}

/** HU-09: descarga la plantilla Excel de la empresa actual. */
export async function descargarPlantillaUsuarios() {
  const respuesta = await apiFetch('/api/usuarios/carga/plantilla')
  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => null)
    throw new Error(cuerpo?.message ?? 'No se pudo descargar la plantilla')
  }
  return respuesta.blob()
}

/** HU-09: procesa un Excel y devuelve el resumen de creación. */
export async function cargarUsuariosExcel(archivo: File) {
  const formulario = new FormData()
  formulario.append('archivo', archivo)
  return leer<ResultadoCargaDto>(
    await apiFetch('/api/usuarios/carga', { method: 'POST', body: formulario }),
  )
}

export async function listarCatalogo(tipo: TipoCatalogo) {
  return leer<CatalogoItemDto[]>(await apiFetch(`/api/catalogos/${tipo}`))
}

/** HU-15: un puesto nuevo se registra dentro del área indicada. */
export async function crearCatalogo(tipo: TipoCatalogo, nombre: string, areaId?: string) {
  return leer<CatalogoItemDto>(await apiFetch(`/api/catalogos/${tipo}`, json({ nombre, areaId })))
}

// HU-11
export async function cambiarActivoUsuario(id: string, activo: boolean) {
  return leer<UsuarioListadoDto>(
    await apiFetch(`/api/usuarios/${id}/${activo ? 'reactivar' : 'desactivar'}`, {
      method: 'PATCH',
    }),
  )
}

export async function restablecerPassword(id: string) {
  return leer<{ passwordTemporal: string }>(
    await apiFetch(`/api/usuarios/${id}/restablecer-password`, { method: 'POST' }),
  )
}

// HU-16: cambio de sede, área y puesto
const jsonPatch = (cuerpo: unknown): RequestInit => ({ ...json(cuerpo), method: 'PATCH' })

export async function editarUsuario(id: string, datos: EditarUsuarioRequestDto) {
  return leer<UsuarioListadoDto>(await apiFetch(`/api/usuarios/${id}/datos`, jsonPatch(datos)))
}

export async function vistaPreviaCambioPuesto(usuarioIds: string[], puestoId: string) {
  return leer<VistaPreviaCambioPuestoDto>(
    await apiFetch('/api/usuarios/puesto/impacto', json({ usuarioIds, puestoId })),
  )
}

export async function cambiarPuesto(usuarioIds: string[], destino: CambiarPuestoRequestDto) {
  return leer<ResultadoCambioPuestoDto>(
    usuarioIds.length === 1
      ? await apiFetch(`/api/usuarios/${usuarioIds[0]}/puesto`, jsonPatch(destino))
      : await apiFetch('/api/usuarios/puesto', jsonPatch({ ...destino, usuarioIds })),
  )
}

export async function historialPuesto(usuarioId: string) {
  return leer<HistorialPuestoDto[]>(await apiFetch(`/api/usuarios/${usuarioId}/historial-puesto`))
}
