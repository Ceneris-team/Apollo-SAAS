import { apiFetch } from '../../../shared/lib/sesion'

/** HU-57 (APO-262): firmantes y vista previa de la plantilla del certificado. */

export type Firmante = {
  nombre: string
  cargo: string | null
  imagenSha256: string | null
}

const BASE = '/api/configuracion-certificado'

async function leer<T>(respuesta: Response): Promise<T> {
  const cuerpo = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = cuerpo?.message
    throw new Error(
      Array.isArray(mensaje)
        ? mensaje.join('. ')
        : (mensaje ?? 'No se pudo completar la operación'),
    )
  }
  return cuerpo as T
}

export async function listarFirmantes() {
  return leer<{ firmantes: Firmante[]; maximo: number }>(await apiFetch(`${BASE}/firmantes`))
}

export async function guardarFirmantes(firmantes: Firmante[]) {
  return leer<{ firmantes: Firmante[]; maximo: number }>(
    await apiFetch(`${BASE}/firmantes`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firmantes }),
    }),
  )
}

export async function subirFirma(archivo: File) {
  const datos = new FormData()
  datos.append('imagen', archivo)
  return leer<{ sha256: string; ancho: number; alto: number }>(
    await apiFetch(`${BASE}/firmas`, { method: 'POST', body: datos }),
  )
}

export const urlFirma = (sha256: string) => `${BASE}/firmas/${sha256}`

/** PDF de la vista previa como URL local (blob) para mostrarlo o abrirlo. */
export async function vistaPrevia() {
  const respuesta = await apiFetch(`${BASE}/vista-previa`)
  if (!respuesta.ok) await leer(respuesta)
  return URL.createObjectURL(await respuesta.blob())
}
