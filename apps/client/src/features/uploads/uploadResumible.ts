import {
  type EstadoSubidaArchivoDto,
  MAX_UPLOAD_BYTES,
  S3_PART_SIZE_BYTES,
} from '@apollo/shared/src/dtos/upload.dto'
import { obtenerUsuarioSesion } from '../../shared/lib/sesion'
import {
  cancelarSubida,
  completarSubida,
  ErrorApiSubida,
  firmarParte,
  iniciarSubida,
  obtenerSubida,
} from './uploadsApi'

const CLAVE_ESTADO = 'apollo-s3-upload'
const CONCURRENCIA = 3
const INTENTOS_POR_PARTE = 3

interface EstadoGuardado {
  id: string
  nombreArchivo: string
  tamanoBytes: number
  ultimaModificacion: number
  tipoContenido: string
}

export interface ProgresoSubida {
  bytesSubidos: number
  bytesTotales: number
  partesCompletadas: number
  cantidadPartes: number
}

export interface ResultadoSubida {
  id: string
  yaEstabaCompleta: boolean
}

function claveLocal(archivo: File, usuarioId: string) {
  return `${CLAVE_ESTADO}:${usuarioId}:${archivo.size}:${archivo.lastModified}:${archivo.name}`
}

function leerEstado(clave: string): EstadoGuardado | null {
  let valor: string | null
  try {
    valor = localStorage.getItem(clave)
  } catch {
    throw new Error('El navegador no permite guardar el estado para reanudar la carga.')
  }
  if (!valor) return null

  try {
    const estado: unknown = JSON.parse(valor)
    if (
      typeof estado === 'object' &&
      estado !== null &&
      'id' in estado &&
      typeof estado.id === 'string' &&
      'nombreArchivo' in estado &&
      typeof estado.nombreArchivo === 'string' &&
      'tamanoBytes' in estado &&
      typeof estado.tamanoBytes === 'number' &&
      'ultimaModificacion' in estado &&
      typeof estado.ultimaModificacion === 'number' &&
      'tipoContenido' in estado &&
      typeof estado.tipoContenido === 'string'
    ) {
      return estado as EstadoGuardado
    }
  } catch {
    quitarEstado(clave)
    return null
  }
  quitarEstado(clave)
  return null
}

function guardarEstado(clave: string, estado: EstadoGuardado) {
  try {
    localStorage.setItem(clave, JSON.stringify(estado))
  } catch {
    throw new Error('No se pudo guardar el identificador de carga para reanudarla.')
  }
}

function quitarEstado(clave: string) {
  try {
    localStorage.removeItem(clave)
  } catch {
    throw new Error('No se pudo limpiar el estado local de la carga.')
  }
}

function abortError() {
  return new DOMException('La carga se pausó.', 'AbortError')
}

function esperar(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError())
      return
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', cancelar)
      resolve()
    }, ms)
    const cancelar = () => {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', cancelar)
      reject(abortError())
    }
    signal.addEventListener('abort', cancelar, { once: true })
  })
}

function subirParte(
  url: string,
  contenido: Blob,
  signal: AbortSignal,
  progreso: (bytes: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError())
      return
    }
    const xhr = new XMLHttpRequest()
    const limpiar = () => signal.removeEventListener('abort', cancelar)
    const cancelar = () => xhr.abort()
    xhr.open('PUT', url)
    xhr.upload.onprogress = (evento) => {
      progreso(Math.min(evento.loaded, contenido.size))
    }
    xhr.onload = () => {
      limpiar()
      if (xhr.status >= 200 && xhr.status < 300) resolve()
      else reject(new Error(`S3 rechazó una parte de la carga (HTTP ${xhr.status}).`))
    }
    xhr.onerror = () => {
      limpiar()
      reject(new Error('Se interrumpió la conexión con S3.'))
    }
    xhr.onabort = () => {
      limpiar()
      reject(abortError())
    }
    signal.addEventListener('abort', cancelar, { once: true })
    xhr.send(contenido)
  })
}

function tamanoEsperadoParte(archivo: File, numero: number) {
  const inicio = (numero - 1) * S3_PART_SIZE_BYTES
  return Math.min(S3_PART_SIZE_BYTES, archivo.size - inicio)
}

function actualizarProgreso(
  completadas: Map<number, number>,
  activas: Map<number, number>,
  bytesTotales: number,
  cantidadPartes: number,
  onProgress: (progreso: ProgresoSubida) => void,
) {
  const bytesSubidos = Math.min(
    bytesTotales,
    [...completadas.values()].reduce((total, bytes) => total + bytes, 0) +
      [...activas.values()].reduce((total, bytes) => total + bytes, 0),
  )
  onProgress({
    bytesSubidos,
    bytesTotales,
    partesCompletadas: completadas.size,
    cantidadPartes,
  })
}

export async function subirArchivoResumible(
  archivo: File,
  signal: AbortSignal,
  onProgress: (progreso: ProgresoSubida) => void,
  onNotice: (mensaje: string) => void,
): Promise<ResultadoSubida> {
  if (archivo.size < 1 || archivo.size > MAX_UPLOAD_BYTES) {
    throw new Error('El archivo debe pesar más de 0 bytes y no superar 10 GiB.')
  }
  const usuario = obtenerUsuarioSesion()
  if (!usuario?.id) throw new Error('Inicia sesión para subir archivos.')

  const clave = claveLocal(archivo, usuario.id)
  const tipoContenido = archivo.type || 'application/octet-stream'
  let subida: EstadoSubidaArchivoDto | null = null
  let estado = leerEstado(clave)

  if (estado) {
    if (
      estado.nombreArchivo !== archivo.name ||
      estado.tamanoBytes !== archivo.size ||
      estado.ultimaModificacion !== archivo.lastModified ||
      estado.tipoContenido !== tipoContenido
    ) {
      quitarEstado(clave)
      estado = null
    } else {
      try {
        subida = await obtenerSubida(estado.id)
      } catch (error) {
        if (!(error instanceof ErrorApiSubida) || ![404, 410].includes(error.status)) {
          throw error
        }
        quitarEstado(clave)
        estado = null
        onNotice('La carga anterior ya no está disponible; se iniciará desde cero.')
      }
    }
  }

  if (subida?.estado === 'COMPLETADA') {
    quitarEstado(clave)
    return { id: subida.id, yaEstabaCompleta: true }
  }
  if (subida?.estado === 'ABORTADA') {
    quitarEstado(clave)
    subida = null
    estado = null
    onNotice('La carga anterior fue cancelada; se iniciará desde cero.')
  }

  if (!subida) {
    const creada = await iniciarSubida(archivo)
    try {
      guardarEstado(clave, {
        id: creada.id,
        nombreArchivo: archivo.name,
        tamanoBytes: archivo.size,
        ultimaModificacion: archivo.lastModified,
        tipoContenido,
      })
    } catch (error) {
      await cancelarSubida(creada.id)
      throw error
    }
    subida = { ...creada, partes: [] }
  }

  const cantidadPartes = Math.ceil(archivo.size / subida.tamanoParte)
  const sesion = subida
  const completadas = new Map<number, number>()
  for (const parte of subida.partes) {
    if (parte.tamanoBytes === tamanoEsperadoParte(archivo, parte.numero)) {
      completadas.set(parte.numero, parte.tamanoBytes)
    }
  }
  const activas = new Map<number, number>()
  actualizarProgreso(completadas, activas, archivo.size, cantidadPartes, onProgress)

  const pendientes = Array.from({ length: cantidadPartes }, (_, indice) => indice + 1).filter(
    (numero) => !completadas.has(numero),
  )
  let siguiente = 0

  async function trabajador() {
    while (siguiente < pendientes.length) {
      if (signal.aborted) throw abortError()
      const numero = pendientes[siguiente++]
      const inicio = (numero - 1) * sesion.tamanoParte
      const parte = archivo.slice(inicio, Math.min(inicio + sesion.tamanoParte, archivo.size))
      let ultimoError: unknown

      for (let intento = 0; intento < INTENTOS_POR_PARTE; intento += 1) {
        if (signal.aborted) throw abortError()
        try {
          const firmada = await firmarParte(sesion.id, numero)
          await subirParte(firmada.url, parte, signal, (bytes) => {
            activas.set(numero, bytes)
            actualizarProgreso(completadas, activas, archivo.size, cantidadPartes, onProgress)
          })
          activas.delete(numero)
          completadas.set(numero, parte.size)
          actualizarProgreso(completadas, activas, archivo.size, cantidadPartes, onProgress)
          ultimoError = undefined
          break
        } catch (error) {
          activas.delete(numero)
          if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
            throw abortError()
          }
          ultimoError = error
          if (intento + 1 < INTENTOS_POR_PARTE) {
            await esperar(500 * 2 ** intento, signal)
          }
        }
      }
      if (ultimoError !== undefined) throw ultimoError
    }
  }

  const resultados = await Promise.allSettled(
    Array.from({ length: Math.min(CONCURRENCIA, pendientes.length) }, () => trabajador()),
  )
  const fallo = resultados.find(
    (resultado): resultado is PromiseRejectedResult => resultado.status === 'rejected',
  )
  if (fallo) throw fallo.reason
  if (signal.aborted) throw abortError()

  const resultado = await completarSubida(sesion.id)
  quitarEstado(clave)
  return { id: resultado.id, yaEstabaCompleta: false }
}
