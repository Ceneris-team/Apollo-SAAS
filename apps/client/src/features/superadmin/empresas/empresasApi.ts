import type {
  ActualizarTemaEmpresaRequestDto,
  CrearAdministradorRequestDto,
  CrearAdministradorResponseDto,
  EmpresaDto,
  EmpresaListadoDto,
  RestablecerPasswordAdministradorResponseDto,
} from '@apollo/shared/src/dtos/empresa.dto'
import type { CapacitacionDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import type {
  BuscarUsuariosResponseDto,
  EditarUsuarioRequestDto,
  UsuarioListadoDto,
} from '@apollo/shared/src/dtos/usuario.dto'

import { apiFetch } from '../../../shared/lib/sesion'

const BASE = '/api/empresas'

/** Error con el mensaje que devuelve NestJS (string o lista de validaciones). */
export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function leer<T>(respuesta: Response): Promise<T> {
  const cuerpo = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = cuerpo?.message
    throw new ApiError(
      respuesta.status,
      Array.isArray(mensaje)
        ? mensaje.join('. ')
        : (mensaje ?? 'No se pudo completar la operación'),
    )
  }
  return cuerpo as T
}

export async function listarEmpresas() {
  return leer<EmpresaListadoDto[]>(await apiFetch(BASE))
}

type CapacitacionEmpresa = Pick<
  CapacitacionDto,
  'id' | 'titulo' | 'categoria' | 'duracionMinutos' | 'estado'
>
type CapacitacionesEmpresa = Omit<BuscarUsuariosResponseDto, 'items'> & {
  items: CapacitacionEmpresa[]
}

export async function listarUsuariosEmpresa(
  empresaId: string,
  pagina: number,
  signal: AbortSignal,
) {
  return leer<BuscarUsuariosResponseDto>(
    await apiFetch(`${BASE}/${empresaId}/usuarios?pagina=${pagina}`, { signal }),
  )
}

export async function listarCapacitacionesEmpresa(
  empresaId: string,
  pagina: number,
  signal: AbortSignal,
) {
  return leer<CapacitacionesEmpresa>(
    await apiFetch(`${BASE}/${empresaId}/capacitaciones?pagina=${pagina}`, { signal }),
  )
}

export async function editarUsuarioEmpresa(
  empresaId: string,
  usuarioId: string,
  datos: EditarUsuarioRequestDto,
) {
  return leer<UsuarioListadoDto>(
    await apiFetch(`${BASE}/${empresaId}/usuarios/${usuarioId}/datos`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
    }),
  )
}

export async function cambiarActivoUsuarioEmpresa(
  empresaId: string,
  usuarioId: string,
  activo: boolean,
) {
  return leer<UsuarioListadoDto>(
    await apiFetch(
      `${BASE}/${empresaId}/usuarios/${usuarioId}/${activo ? 'reactivar' : 'desactivar'}`,
      { method: 'PATCH' },
    ),
  )
}

export async function crearEmpresa(datos: {
  razonSocial: string
  ruc: string
  subdominio: string
  logo: File
}) {
  const formulario = new FormData()
  formulario.append('razonSocial', datos.razonSocial)
  formulario.append('ruc', datos.ruc)
  formulario.append('subdominio', datos.subdominio)
  formulario.append('logo', datos.logo)
  return leer<EmpresaDto>(await apiFetch(BASE, { method: 'POST', body: formulario }))
}

export async function crearAdministrador(empresaId: string, datos: CrearAdministradorRequestDto) {
  return leer<CrearAdministradorResponseDto>(
    await apiFetch(`${BASE}/${empresaId}/administrador`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
    }),
  )
}

export async function restablecerPasswordAdministrador(empresaId: string) {
  return leer<RestablecerPasswordAdministradorResponseDto>(
    await apiFetch(`${BASE}/${empresaId}/administrador/restablecer-password`, { method: 'POST' }),
  )
}

export async function cambiarEstadoEmpresa(
  empresaId: string,
  accion: 'suspender' | 'reactivar',
  motivo?: string,
) {
  return leer<EmpresaDto>(
    await apiFetch(`${BASE}/${empresaId}/${accion}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: motivo?.trim() || undefined }),
    }),
  )
}

/** HT-08: colores de marca de la empresa. */
export async function actualizarTemaEmpresa(
  empresaId: string,
  tema: ActualizarTemaEmpresaRequestDto,
) {
  return leer<Pick<EmpresaDto, 'id' | 'colorPrimario' | 'colorAcento'>>(
    await apiFetch(`${BASE}/${empresaId}/tema`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tema),
    }),
  )
}
