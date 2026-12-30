import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CertificadoEnPreparacion,
  ErrorSolicitudCertificado,
  guardarPdfCertificado,
  ImagenCertificadoNoDisponible,
  obtenerPdfCertificado,
} from './descargarCertificado'

export type AvisoDescargaCertificado =
  | {
      tipo:
        | 'procesando'
        | 'pendiente'
        | 'generacion'
        | 'conexion'
        | 'sesion'
        | 'no-encontrado'
        | 'permiso'
      detalle?: string
    }
  | { tipo: 'error'; detalle: string }

export function avisoDeCertificado(error: unknown): AvisoDescargaCertificado {
  if (error instanceof CertificadoEnPreparacion)
    return { tipo: error.estado === 'PENDIENTE' ? 'pendiente' : 'generacion' }
  if (error instanceof ErrorSolicitudCertificado) {
    if (error.status === 401) return { tipo: 'sesion' }
    if (error.status === 403) return { tipo: 'permiso' }
    if (error.status === 404) return { tipo: 'no-encontrado' }
  }
  if (error instanceof TypeError || (error instanceof Error && error.message === 'Failed to fetch'))
    return { tipo: 'conexion' }
  return {
    tipo: 'error',
    detalle:
      error instanceof ImagenCertificadoNoDisponible
        ? error.message
        : 'No se pudo obtener el certificado. Inténtalo nuevamente.',
  }
}

type Operacion = (signal: AbortSignal) => Promise<void>

/** Un único proceso por instancia; el PDF obtenido se reutiliza al descargar o imprimir. */
export function useDescargarCertificado(codigo: string) {
  const [aviso, setAviso] = useState<AvisoDescargaCertificado>()
  const [pdf, setPdf] = useState<{ codigo: string; archivo: Blob }>()
  const [completado, setCompletado] = useState(false)
  const solicitud = useRef<AbortController | null>(null)

  useEffect(() => {
    setAviso(undefined)
    setPdf(undefined)
    setCompletado(false)
    return () => {
      solicitud.current?.abort()
      solicitud.current = null
    }
  }, [codigo])

  const ejecutar = useCallback(async (operacion: Operacion) => {
    if (solicitud.current) return
    const controller = new AbortController()
    solicitud.current = controller
    setAviso({ tipo: 'procesando' })
    try {
      await operacion(controller.signal)
      if (!controller.signal.aborted) {
        setCompletado(true)
        setAviso(undefined)
      }
    } catch (error) {
      if (!controller.signal.aborted && (error as { name?: string })?.name !== 'AbortError')
        setAviso(avisoDeCertificado(error))
    } finally {
      if (solicitud.current === controller) solicitud.current = null
    }
  }, [])

  const cargarPdf = useCallback(
    () =>
      ejecutar(async (signal) => {
        const archivo = await obtenerPdfCertificado(codigo, { signal })
        if (!signal.aborted) setPdf({ codigo, archivo })
      }),
    [codigo, ejecutar],
  )

  const archivo = pdf?.codigo === codigo ? pdf.archivo : undefined
  const descargar = (alternativa?: Operacion) =>
    ejecutar(async (signal) => {
      if (archivo) guardarPdfCertificado(codigo, archivo)
      else if (alternativa) await alternativa(signal)
      else {
        const obtenido = await obtenerPdfCertificado(codigo, { signal })
        if (signal.aborted) return
        setPdf({ codigo, archivo: obtenido })
        guardarPdfCertificado(codigo, obtenido)
      }
    })

  return {
    aviso,
    archivo,
    completado,
    ocupado: aviso?.tipo === 'procesando',
    cargarPdf,
    descargar,
    ejecutar,
  }
}
