import { Clapperboard, Gamepad2, Presentation, type LucideIcon } from 'lucide-react'
import type {
  CapsulaDto,
  ContenidoCapsula,
  MaterialParaCapsulaDto,
  TipoCapsula,
} from '@apollo/shared/src/dtos/capsula.dto'
import { materialApi } from './subidaMaterial'

export const DURACION_MIN_CAPSULA_IA_SEG = 180
export const DURACION_MAX_CAPSULA_IA_SEG = 300

export { ErrorApi } from './subidaMaterial'

export const capsulasApi = <T>(cursoId: string, ruta = '', method = 'GET', body?: unknown) =>
  materialApi<T>(`/api/capacitaciones/${cursoId}/${ruta || 'capsulas'}`, method, body)

/** Presentación de cada tipo: icono, nombre y colores del sistema de diseño. */
export const TIPOS: Record<
  TipoCapsula,
  { nombre: string; descripcion: string; icono: LucideIcon; clase: string; extensiones: string[] }
> = {
  VIDEO: {
    nombre: 'Video',
    descripcion: 'Un fragmento de un video MP4 o MOV.',
    icono: Clapperboard,
    clase: 'bg-ds-accent-subtle text-ds-accent',
    extensiones: ['mp4', 'mov'],
  },
  DIAPOSITIVAS: {
    nombre: 'Diapositivas',
    descripcion: 'Un grupo de páginas de un PDF o una presentación.',
    icono: Presentation,
    clase: 'bg-ds-active-bg text-ds-active',
    extensiones: ['pdf', 'ppt', 'pptx'],
  },
  JUEGO: {
    nombre: 'Escenario',
    descripcion: 'Una situación de decisión («¿qué harías?») con opciones y consecuencias.',
    icono: Gamepad2,
    clase: 'bg-ds-secondary text-ds-text-secondary',
    extensiones: [],
  },
}

/** 75.5 → "1:15" ; 3725 → "1:02:05" */
export function tiempo(segundos: number) {
  const s = Math.round(segundos)
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60
  const dos = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${dos(m)}:${dos(r)}` : `${m}:${dos(r)}`
}
export function tiempoPreciso(segundos: number) {
  const totalMs = Math.round(segundos * 1000)
  const h = Math.floor(totalMs / 3_600_000)
  const m = Math.floor((totalMs % 3_600_000) / 60_000)
  const sMs = totalMs % 60_000
  const s = Math.floor(sMs / 1000)
  const ms = sMs % 1000
  const dos = (n: number) => String(n).padStart(2, '0')
  const marca = `${dos(s)}.${String(ms).padStart(3, '0')}`
  return h ? `${h}:${dos(m)}:${marca}` : `${m}:${marca}`
}
/** Acepta "1:15", "01:02:05" o "75"; null si no es válido. */
export function leerTiempo(texto: string): number | null {
  const partes = texto.trim().split(':')
  if (!partes.length || partes.length > 3 || partes.some((p) => !/^\d+(\.\d+)?$/.test(p)))
    return null
  return partes.reduce((total, p) => total * 60 + Number(p), 0)
}
export function duracionTexto(segundos: number) {
  if (segundos < 60) return `${Math.round(segundos)} s`
  const min = Math.round(segundos / 60)
  return min < 60
    ? `${min} min`
    : `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim()
}

export const duracionVideo = (m?: MaterialParaCapsulaDto | null) => {
  const v = Number(m?.metadatos?.duracionSegundos)
  return Number.isFinite(v) && v > 0 ? v : null
}
export const totalDiapositivas = (m?: MaterialParaCapsulaDto | null) => {
  const v = Number(m?.metadatos?.paginas ?? m?.metadatos?.diapositivas)
  return Number.isFinite(v) && v > 0 ? v : null
}

/** Resumen corto del contenido para tarjetas y vista previa. */
export function resumen(c: Pick<CapsulaDto, 'tipo' | 'contenido'>) {
  if (c.tipo === 'DIAPOSITIVAS' && 'texto' in c.contenido) return 'Pantalla propia'
  const k = c.contenido as Partial<{
    inicioSeg: number
    finSeg: number
    desde: number
    hasta: number | null
  }>
  if (c.tipo === 'VIDEO' && k.inicioSeg !== undefined && k.finSeg !== undefined)
    return `${tiempo(k.inicioSeg)} – ${tiempo(k.finSeg)} · ${duracionTexto(k.finSeg - k.inicioSeg)}`
  if (c.tipo === 'DIAPOSITIVAS' && k.desde !== undefined) {
    if (k.hasta === null || k.hasta === undefined)
      return `Desde la diapositiva ${k.desde} hasta el final`
    return k.desde === k.hasta
      ? `Diapositiva ${k.desde}`
      : `Diapositivas ${k.desde} – ${k.hasta} · ${k.hasta - k.desde + 1} en total`
  }
  if (c.tipo === 'JUEGO') {
    const nodos = (c.contenido as { nodos?: unknown[] }).nodos
    if (!nodos?.length) return 'Escenario por armar'
    return nodos.length === 1 ? 'Escenario de 1 paso' : `Escenario de ${nodos.length} pasos`
  }
  return 'Configuración pendiente'
}

export function segundosVideo(capsulas: { tipo: TipoCapsula; contenido: ContenidoCapsula }[]) {
  return capsulas.reduce((t, c) => {
    const k = c.contenido as Partial<{ inicioSeg: number; finSeg: number }>
    return c.tipo === 'VIDEO' && k.finSeg !== undefined && k.inicioSeg !== undefined
      ? t + k.finSeg - k.inicioSeg
      : t
  }, 0)
}

export const rutaBase = (rol: string, cursoId: string) =>
  `${rol === 'SUPERVISOR' ? '/supervisor' : '/admin'}/capacitaciones/${cursoId}`
