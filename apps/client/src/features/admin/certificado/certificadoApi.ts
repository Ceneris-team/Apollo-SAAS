import type { FirmasPredeterminadasDto } from '@apollo/shared/src/dtos/firmas.dto'
import { apiFetch } from '../../../shared/lib/sesion'

/** HU-57 (APO-262): firmantes y vista previa de la plantilla del certificado. */

const BASE = '/api/configuracion-certificado'

async function leer<T>(respuesta: Response): Promise<T> {
  const cuerpo = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    if (respuesta.status >= 500)
      throw new Error('No se pudo completar la operación. Vuelve a intentarlo.')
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
  return leer<FirmasPredeterminadasDto>(await apiFetch(`${BASE}/firmantes`))
}

export async function guardarFirmantes(firmaIds: string[]) {
  return leer<FirmasPredeterminadasDto>(
    await apiFetch(`${BASE}/firmantes`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firmaIds }),
    }),
  )
}

export async function vistaPrevia() {
  const respuesta = await apiFetch(`${BASE}/vista-previa`)
  if (!respuesta.ok) await leer(respuesta)
  return respuesta.blob()
}
