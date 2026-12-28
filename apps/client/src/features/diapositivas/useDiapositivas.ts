import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnchoDiapositiva, DiapositivasDto } from '@apollo/shared/src/dtos/capsula.dto'
import { capsulasApi } from '../admin/capacitaciones/capsulas'
import { olvidarPrimeraRespuesta, primeraRespuesta } from './precargaVisor'

/** DEF-42: los renders anteriores no tienen la versión de 5120 px. */
export type Urls = Partial<Record<AnchoDiapositiva, string>>
export type Diapositiva = Omit<DiapositivasDto['diapositivas'][number], 'urls'>
export interface EstadoDiapositivas {
  estado: 'CARGANDO' | DiapositivasDto['estado']
  motivo: string | null
  titulo: string
  total: number
  diapositivas: Diapositiva[]
}

/** Diapositivas que se firman por petición: la actual, la anterior y las siguientes. */
const TRAMO = 8
/** Renovar las URLs antes de que caduquen (un visor puede quedar abierto mucho rato). */
const MARGEN_EXPIRACION_MS = 5 * 60_000
const ESPERA_PROCESANDO_MS = 4000
const ESPERA_MAX_MS = 30_000

const sinUrls = ({
  numero,
  pagina,
  ancho,
  alto,
  lqip,
}: DiapositivasDto['diapositivas'][number]): Diapositiva => ({ numero, pagina, ancho, alto, lqip })

/**
 * HU-20: carga las diapositivas de una cápsula por tramos. La primera petición
 * trae las dimensiones y vistas previas de todas y las URLs de las primeras; al
 * avanzar se piden las siguientes antes de necesitarlas.
 */
export function useDiapositivas(cursoId: string, capsulaId: string) {
  // DEF-183: en un enlace directo la primera respuesta ya llegó antes de montar el visor.
  const [inicial] = useState(() => primeraRespuesta(cursoId, capsulaId))
  const [datos, setDatos] = useState<EstadoDiapositivas>(() =>
    inicial
      ? {
          estado: inicial.estado,
          motivo: inicial.motivo,
          titulo: inicial.capsula.titulo,
          total: inicial.total,
          diapositivas: inicial.diapositivas.map(sinUrls),
        }
      : { estado: 'CARGANDO', motivo: null, titulo: '', total: 0, diapositivas: [] },
  )
  const [urls, setUrls] = useState<Map<number, Urls>>(
    () => new Map(inicial?.diapositivas.flatMap((d) => (d.urls ? [[d.numero, d.urls]] : []))),
  )
  const pedidos = useRef(new Set<number>())
  const expira = useRef(inicial?.expiraEn ? new Date(inicial.expiraEn).getTime() : 0)
  const montado = useRef(true)
  const ruta = `capsulas/${capsulaId}/diapositivas`

  const pedir = useCallback(
    async (desde: number, cantidad = TRAMO) => {
      if (pedidos.current.has(desde)) return
      pedidos.current.add(desde)
      try {
        const r = await capsulasApi<DiapositivasDto>(
          cursoId,
          `${ruta}?desde=${desde}&cantidad=${cantidad}`,
        )
        if (!montado.current) return
        // DEF-183: la vista previa solo llega con el tramo pedido; las ya recibidas se conservan.
        setDatos((previos) => {
          const lqips = new Map(previos.diapositivas.map((d) => [d.numero, d.lqip]))
          return {
            estado: r.estado,
            motivo: r.motivo,
            titulo: r.capsula.titulo,
            total: r.total,
            diapositivas: r.diapositivas.map((d) => ({
              ...sinUrls(d),
              lqip: d.lqip ?? lqips.get(d.numero),
            })),
          }
        })
        if (r.expiraEn) expira.current = new Date(r.expiraEn).getTime()
        const nuevas = r.diapositivas.filter((d) => d.urls)
        if (nuevas.length)
          setUrls((prev) => {
            const m = new Map(prev)
            for (const d of nuevas) m.set(d.numero, d.urls!)
            return m
          })
      } catch (e) {
        if (montado.current)
          setDatos((d) =>
            d.total
              ? d
              : {
                  ...d,
                  estado: 'ERROR',
                  motivo:
                    e instanceof Error ? e.message : 'No se pudieron cargar las diapositivas.',
                },
          )
      } finally {
        pedidos.current.delete(desde)
      }
    },
    [cursoId, ruta],
  )

  useEffect(() => {
    montado.current = true
    olvidarPrimeraRespuesta(cursoId, capsulaId)
    if (inicial?.capsula.id !== capsulaId) void pedir(1, 6)
    return () => {
      montado.current = false
    }
  }, [pedir, inicial, cursoId, capsulaId])

  // Mientras el servidor genera las imágenes, volver a consultar hasta LISTO o ERROR.
  // DEF-18: si la respuesta sigue en PROCESANDO el estado no cambia y el efecto no se
  // vuelve a ejecutar, así que el propio ciclo programa la siguiente consulta, con una
  // espera que crece hasta ESPERA_MAX_MS. Al cambiar de estado o desmontar se detiene.
  useEffect(() => {
    if (datos.estado !== 'PROCESANDO') return
    let cancelado = false
    let intento = 0
    let t: ReturnType<typeof setTimeout> | undefined
    const programar = () => {
      const espera = Math.min(ESPERA_PROCESANDO_MS * 1.5 ** intento, ESPERA_MAX_MS)
      t = setTimeout(async () => {
        if (cancelado) return
        intento += 1
        await pedir(1, 6)
        if (!cancelado) programar()
      }, espera)
    }
    programar()
    return () => {
      cancelado = true
      clearTimeout(t)
    }
  }, [datos.estado, pedir])

  /** Asegura las URLs alrededor de `numero` (y renueva todas si están por caducar). */
  const asegurar = useCallback(
    (numero: number, adelante = 3) => {
      if (datos.estado !== 'LISTO') return
      if (expira.current && expira.current - Date.now() < MARGEN_EXPIRACION_MS) {
        expira.current = 0
        setUrls(new Map())
        void pedir(Math.max(1, numero - 1))
        return
      }
      const falta = []
      for (let n = Math.max(1, numero - 1); n <= Math.min(datos.total, numero + adelante); n++)
        if (!urls.has(n)) falta.push(n)
      if (falta.length) void pedir(falta[0])
    },
    [datos.estado, datos.total, urls, pedir],
  )

  /** Para el panel de miniaturas: URLs de todo el recorrido, en tramos de 40. */
  const asegurarTodas = useCallback(() => {
    if (datos.estado !== 'LISTO') return
    for (let desde = 1; desde <= datos.total; desde += 40) {
      let completo = true
      for (let n = desde; n < Math.min(desde + 40, datos.total + 1); n++)
        if (!urls.has(n)) {
          completo = false
          break
        }
      if (!completo) void pedir(desde, 40)
    }
  }, [datos.estado, datos.total, urls, pedir])

  return { ...datos, urls, asegurar, asegurarTodas, reintentar: () => void pedir(1, 6) }
}
