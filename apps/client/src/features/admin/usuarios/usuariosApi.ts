import type {
  BuscarUsuariosFiltros,
  BuscarUsuariosResponseDto,
  CatalogoItemDto,
  CrearUsuarioRequestDto,
  CrearUsuarioResponseDto,
  TipoCatalogo,
  UsuarioListadoDto,
} from '@apollo/shared/src/dtos/usuario.dto'
import { apiFetch } from '../../../shared/lib/sesion'

async function leer<T>(respuesta: Response): Promise<T> {
  const cuerpo = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = cuerpo?.message
    throw new Error(Array.isArray(mensaje) ? mensaje.join('. ') : mensaje ?? 'No se pudo completar la operación')
  }
  return cuerpo as T
}

const json = (cuerpo: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(cuerpo),
})

/** HU-10: búsqueda paginada; el API exige al menos un filtro. */
export async function buscarUsuarios(filtros: BuscarUsuariosFiltros, pagina: number, tamano = TAMANO_PAGINA) {
  const params = new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) })
  for (const [clave, valor] of Object.entries(filtros)) {
    if (typeof valor === 'string' && valor.trim()) params.set(clave, valor.trim())
  }
  return leer<BuscarUsuariosResponseDto>(await apiFetch(`/api/usuarios?${params}`))
}

export const TAMANO_PAGINA = 20

export async function sugerirUsuario(nombres: string, apellidos: string) {
  const params = new URLSearchParams({ nombres, apellidos })
  return (await leer<{ usuario: string }>(await apiFetch(`/api/usuarios/sugerir?${params}`))).usuario
}

export async function crearUsuario(datos: CrearUsuarioRequestDto) {
  return leer<CrearUsuarioResponseDto>(await apiFetch('/api/usuarios', json(datos)))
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
    await apiFetch(`/api/usuarios/${id}/${activo ? 'reactivar' : 'desactivar'}`, { method: 'PATCH' }),
  )
}

export async function restablecerPassword(id: string) {
  return leer<{ passwordTemporal: string }>(
    await apiFetch(`/api/usuarios/${id}/restablecer-password`, { method: 'POST' }),
  )
}
