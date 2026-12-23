import { apiFetch } from '../../../shared/lib/sesion'
import { tomarPrecargaApi } from '../../../shared/lib/precargaApi'
import type { MaterialDto } from '@apollo/shared/src/dtos/material.dto'

/** Igual que CODIGO_LIMITE_ALCANZADO de la API (HU-03). */
export const CODIGO_LIMITE_ALCANZADO = 'LIMITE_ALCANZADO'

export class ErrorApi extends Error {
  readonly status: number
  readonly code?: string
  readonly datos?: unknown
  constructor(message: string, status: number, code?: string, datos?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.datos = datos
  }
}
export async function materialApi<T>(
  url: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  // DEF-183: si la app ya lanzó esta consulta al arrancar, se aprovecha su respuesta.
  const precargada = method === 'GET' && body === undefined ? tomarPrecargaApi(url) : undefined
  const response =
    (await precargada?.catch(() => undefined)) ??
    (await apiFetch(url, {
      method,
      signal,
      ...(body !== undefined
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
    }))
  const data = await response.json().catch(() => null)
  if (!response.ok)
    throw new ErrorApi(
      Array.isArray(data?.message)
        ? data.message.join('. ')
        : data?.message || 'No se pudo completar la operación.',
      response.status,
      data?.code ?? data?.codigo,
      data,
    )
  return data as T
}
function pausa(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Pausado', 'AbortError'))
      return
    }
    const abortar = () => {
      clearTimeout(timer)
      reject(new DOMException('Pausado', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abortar)
      resolve()
    }, ms)
    signal.addEventListener('abort', abortar, { once: true })
  })
}
export async function reintentar<T>(
  fn: () => Promise<T>,
  signal: AbortSignal,
  esperando: () => void,
): Promise<T> {
  let fallos = 0
  for (;;) {
    signal.throwIfAborted()
    try {
      return await fn()
    } catch (e) {
      if (signal.aborted) throw e
      if (e instanceof ErrorApi && e.code === 'ALMACEN_NO_CONFIGURADO') throw e
      // DEF-25 (HU-03): sin cupo de almacenamiento no hay nada que reintentar; el 409
      // llega con su mensaje y se muestra de inmediato, sin sugerir reanudar.
      if (e instanceof ErrorApi && e.code === CODIGO_LIMITE_ALCANZADO) throw e
      if (
        e instanceof ErrorApi &&
        e.status >= 400 &&
        e.status < 500 &&
        ![408, 409, 429].includes(e.status)
      )
        throw e
      fallos++
      if (fallos > 8 && navigator.onLine)
        throw new Error(
          `${e instanceof Error ? e.message : 'No se pudo continuar.'} Las partes confirmadas se conservan; pulsa Reanudar.`,
        )
      esperando()
      await pausa(Math.min(1000 * 2 ** Math.min(fallos, 4), 15000), signal)
    }
  }
}
export async function hashesArchivo(
  file: File,
  parteBytes: number,
  signal: AbortSignal,
  progreso: (porcentaje: number) => void,
) {
  const hashes: string[] = []
  for (let start = 0; start < file.size; start += parteBytes) {
    signal.throwIfAborted()
    const buffer = await file.slice(start, start + parteBytes).arrayBuffer()
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
    hashes.push(btoa(String.fromCharCode(...hash)))
    progreso(Math.round((Math.min(start + parteBytes, file.size) / file.size) * 100))
  }
  return hashes
}
function enviarParte(
  url: string,
  blob: Blob,
  checksum: string,
  signal: AbortSignal,
  progreso: (bytes: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Pausado', 'AbortError'))
      return
    }
    const xhr = new XMLHttpRequest()
    const abortar = () => xhr.abort()
    const terminar = (error?: Error) => {
      signal.removeEventListener('abort', abortar)
      if (error) reject(error)
      else resolve()
    }
    xhr.open('PUT', url)
    xhr.timeout = 120_000
    xhr.setRequestHeader('x-amz-checksum-sha256', checksum)
    xhr.upload.onprogress = (e) => progreso(e.loaded)
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        terminar()
        return
      }
      // Mostrar solo el código conocido, nunca el XML completo (contiene datos de la firma).
      const codigo = xhr.responseText.match(/<Code>([A-Za-z0-9]+)<\/Code>/)?.[1]
      const mensajes: Record<string, string> = {
        AccessDenied: 'S3 rechazó la subida por permisos. Revisa el acceso al bucket.',
        SignatureDoesNotMatch: 'S3 rechazó la firma de la subida. Actualiza la página y reanuda.',
        BadDigest:
          'La integridad de la parte no coincide. Selecciona nuevamente el archivo original.',
        NoSuchUpload: 'La carga ya no existe en S3. Inicia una carga nueva.',
        InvalidRequest: 'S3 rechazó la configuración de la solicitud de subida.',
      }
      const renovar = codigo === 'RequestExpired' || codigo === 'ExpiredToken'
      terminar(
        new ErrorApi(
          mensajes[codigo ?? ''] ??
            `S3 rechazó la parte (HTTP ${xhr.status}${codigo ? `, ${codigo}` : ''}).`,
          renovar ? 408 : xhr.status,
          codigo,
        ),
      )
    }
    xhr.onerror = () =>
      terminar(
        new Error(
          'No se pudo confirmar la respuesta de S3. Comprueba la conexión y el CORS del bucket.',
        ),
      )
    xhr.ontimeout = () => terminar(new Error('La conexión tardó demasiado.'))
    xhr.onabort = () => terminar(new DOMException('Pausado', 'AbortError'))
    signal.addEventListener('abort', abortar, { once: true })
    xhr.send(blob)
  })
}
export async function subirPartes(
  base: string,
  material: MaterialDto,
  file: File,
  parteBytes: number,
  signal: AbortSignal,
  progreso: (bytes: number, texto: string) => void,
) {
  const esperando = () =>
    progreso(
      confirmados,
      navigator.onLine
        ? 'No se confirmó la parte. Comprobando S3 antes de reintentar…'
        : 'Sin conexión. Las partes confirmadas se conservan.',
    )
  let confirmados = 0
  const actual = await reintentar(
    () =>
      materialApi<MaterialDto & { partes: { numero: number; bytes: number }[] }>(
        `${base}/${material.id}`,
        'GET',
        undefined,
        signal,
      ),
    signal,
    esperando,
  )
  if (['COMPLETANDO', 'PROCESANDO', 'LISTO'].includes(actual.estado)) {
    progreso(file.size, 'Archivo recibido')
    return
  }
  if (actual.estado !== 'SUBIENDO')
    throw new Error('Esta carga ya no está activa. Selecciona una carga nueva.')
  const recibidas = new Set(actual.partes.map((p) => p.numero))
  confirmados = actual.partes.reduce((total, p) => total + p.bytes, 0)
  progreso(confirmados, 'Subiendo material')
  for (let numero = 1; numero <= material.hashes.length; numero++) {
    if (recibidas.has(numero)) continue
    const blob = file.slice((numero - 1) * parteBytes, numero * parteBytes)
    await reintentar(
      async () => {
        // La respuesta puede perderse aunque S3 haya recibido la parte: consultar antes de reenviar.
        const estado = await materialApi<
          MaterialDto & { partes: { numero: number; bytes: number }[] }
        >(`${base}/${material.id}`, 'GET', undefined, signal)
        if (['COMPLETANDO', 'PROCESANDO', 'LISTO'].includes(estado.estado)) return
        if (estado.estado !== 'SUBIENDO') throw new ErrorApi('Esta carga ya no está activa.', 400)
        if (estado.partes.some((p) => p.numero === numero && p.bytes === blob.size)) return
        const firma = await materialApi<{ url: string; checksum: string }>(
          `${base}/${material.id}/partes/${numero}`,
          'POST',
          undefined,
          signal,
        )
        await enviarParte(firma.url, blob, firma.checksum, signal, (bytes) =>
          progreso(
            Math.min(file.size - 1, confirmados + Math.min(blob.size, bytes)),
            bytes >= blob.size ? 'Esperando confirmación de S3…' : 'Subiendo material',
          ),
        )
      },
      signal,
      esperando,
    )
    confirmados += blob.size
    progreso(confirmados, 'Subiendo material')
  }
  await reintentar(
    () => materialApi(`${base}/${material.id}/completar`, 'POST', undefined, signal),
    signal,
    esperando,
  )
  progreso(file.size, 'Archivo recibido. Verificando el material.')
}
