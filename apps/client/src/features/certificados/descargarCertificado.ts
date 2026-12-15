import { apiFetch } from '../../shared/lib/sesion'

/**
 * HU-57 (APO-261): descarga el PDF que generó el servidor al aprobar. Ya no
 * se arma en el navegador: el archivo es el mismo para todos y no cambia (CA2).
 *
 * Mientras el servidor lo genera responde 202; se reintenta cada `esperaMs`
 * hasta `intentos` veces (por defecto ~1 minuto, la meta del CA1).
 */
export class CertificadoEnPreparacion extends Error {
  readonly estado: 'PENDIENTE' | 'ERROR'
  constructor(estado: 'PENDIENTE' | 'ERROR') {
    super(
      estado === 'ERROR'
        ? 'No se pudo generar el PDF del certificado. El equipo ya fue avisado.'
        : 'Tu certificado aún se está generando. Inténtalo en unos segundos.',
    )
    this.estado = estado
  }
}

const esperar = (ms: number) => new Promise((listo) => setTimeout(listo, ms))

export async function descargarCertificado(
  codigo: string,
  { intentos = 12, esperaMs = 5000 }: { intentos?: number; esperaMs?: number } = {},
) {
  const url = `/api/certificados/${encodeURIComponent(codigo)}/pdf`
  for (let intento = 1; ; intento++) {
    const respuesta = await apiFetch(url)
    if (respuesta.status === 202) {
      const cuerpo: unknown = await respuesta.json()
      if (
        typeof cuerpo !== 'object' ||
        cuerpo === null ||
        !('estado' in cuerpo) ||
        (cuerpo.estado !== 'PENDIENTE' && cuerpo.estado !== 'ERROR')
      )
        throw new Error('El servidor devolvió un estado inválido al preparar el certificado.')
      const estado = cuerpo.estado
      if (estado === 'ERROR' || intento >= intentos)
        throw new CertificadoEnPreparacion(estado === 'ERROR' ? 'ERROR' : 'PENDIENTE')
      await esperar(esperaMs)
      continue
    }
    if (!respuesta.ok) throw new Error('No se pudo descargar el certificado.')
    const archivo = await respuesta.blob()
    const enlace = document.createElement('a')
    const objeto = URL.createObjectURL(archivo)
    enlace.href = objeto
    enlace.download = `certificado-${codigo}.pdf`
    document.body.append(enlace)
    enlace.click()
    enlace.remove()
    window.setTimeout(() => URL.revokeObjectURL(objeto), 1000)
    return
  }
}
