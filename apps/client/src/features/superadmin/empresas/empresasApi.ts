import type {
  CrearAdministradorRequestDto,
  CrearAdministradorResponseDto,
  EmpresaDto,
  EmpresaListadoDto,
} from '@apollo/shared/src/dtos/empresa.dto'

const BASE = '/api/empresas'

/** Error con el mensaje que devuelve NestJS (string o lista de validaciones). */
export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function leer<T>(respuesta: Response): Promise<T> {
  const cuerpo = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = cuerpo?.message
    throw new ApiError(
      respuesta.status,
      Array.isArray(mensaje) ? mensaje.join('. ') : mensaje ?? 'No se pudo completar la operación',
    )
  }
  return cuerpo as T
}

export async function listarEmpresas() {
  return leer<EmpresaListadoDto[]>(await fetch(BASE))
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
  return leer<EmpresaDto>(await fetch(BASE, { method: 'POST', body: formulario }))
}

export async function crearAdministrador(empresaId: string, datos: CrearAdministradorRequestDto) {
  return leer<CrearAdministradorResponseDto>(
    await fetch(`${BASE}/${empresaId}/administrador`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
    }),
  )
}
