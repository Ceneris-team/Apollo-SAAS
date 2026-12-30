import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as EventoPuntero,
} from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  LoaderCircle,
  Maximize,
  Minimize,
  RefreshCw,
  RotateCw,
  Scan,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { cn } from '../../shared/lib/cn'
import './visor-diapositivas.css'
import { useDiapositivas, type Urls } from './useDiapositivas'
import {
  acotar,
  ajustar,
  alternarZoom,
  anchosDisponibles,
  direccionDeslizar,
  elegirAncho,
  VISTA_INICIAL,
  zoomEn,
  zoomMaximo,
  type Base,
  ZOOM_MIN,
  type Ancho,
  type Punto,
  type Tamano,
  type Vista,
} from './zoom'

/** Detecta red lenta o ahorro de datos (Chrome/Android; en otros navegadores no se sabe). */
function redLenta() {
  const c = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection
  return !!c && (c.saveData === true || c.effectiveType === 'slow-2g' || c.effectiveType === '2g')
}
const PASO_ZOOM = 1.5
const CLAVE_AVISO_GIRO = 'apollo:aviso-girar-visto'

const sobreBoton = (t: EventTarget) => t instanceof Element && !!t.closest('button')

/**
 * HU-20 (APO-98): visor de diapositivas para celular y PC.
 * - Muestra al instante una vista previa borrosa y luego la imagen del tamaño justo.
 * - Al ampliar carga la versión de 2560 o 5120 px (pantallas densas, DEF-42) y no amplía
 *   más de lo que la mayor muestra nítido.
 * - Celular: deslizar para avanzar, pellizcar para ampliar, arrastrar para desplazar y doble toque.
 * - PC: flechas, +/−, Ctrl + rueda, doble clic, F para pantalla completa.
 */
export function VisorDiapositivas({
  cursoId,
  capsulaId,
  volverA,
  integrado,
  alCompletar,
  diapositivaInicial = 1,
  alCambiarDiapositiva,
}: {
  cursoId: string
  capsulaId: string
  volverA: string
  integrado?: boolean
  alCompletar?: () => void
  /** HU-47: diapositiva donde quedó el trabajador. */
  diapositivaInicial?: number
  /** HU-47: avisa la diapositiva abierta para guardar el avance. */
  alCambiarDiapositiva?: (numero: number) => void
}) {
  const d = useDiapositivas(cursoId, capsulaId)
  const [actual, setActual] = useState(() => Math.max(1, Math.floor(diapositivaInicial)))
  const [vista, setVista] = useState<Vista>(VISTA_INICIAL)
  const [gesto, setGesto] = useState(false)
  const [arrastre, setArrastre] = useState(0)
  const [miniaturas, setMiniaturas] = useState(false)
  /** DEF-160: '' sin pantalla completa, 'nativa' con la del navegador, 'css' con el respaldo (iPhone). */
  const [completa, setCompleta] = useState<'' | 'nativa' | 'css'>('')
  const [tam, setTam] = useState<Tamano>({ ancho: 0, alto: 0 })
  /** Mayor ancho ya descargado de cada diapositiva: nunca se baja de calidad. */
  const [cargadas, setCargadas] = useState<Record<number, Ancho>>({})
  const [avisoGiro, setAvisoGiro] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const escenario = useRef<HTMLDivElement>(null)
  const primeraMedida = useRef(false)

  const hoja = d.diapositivas[actual - 1]
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  const ajustada = hoja ? ajustar(tam, hoja) : { ancho: 0, alto: 0 }
  const urlsActual = d.urls.get(actual)
  // DEF-42: en pantallas densas se amplía con la imagen de 5120 px (si el render la tiene).
  const disponibles = hoja ? anchosDisponibles(urlsActual, hoja.ancho) : []
  // DEF-17: no se amplía más allá de lo que la imagen más grande muestra nítido.
  const zoomMax = hoja
    ? zoomMaximo(ajustada.ancho, dpr, hoja.ancho, disponibles[disponibles.length - 1])
    : ZOOM_MIN
  const base: Base = { ...ajustada, zoomMax }
  const deseado = elegirAncho(base.ancho, dpr, vista.escala, redLenta(), disponibles)
  const mostrado = cargadas[actual]
  useEffect(() => {
    if (mostrado && actual === d.total) alCompletar?.()
  }, [actual, d.total, mostrado, alCompletar])
  // HU-47: si el material ahora tiene menos diapositivas, se retoma en la última.
  useEffect(() => {
    if (d.total && actual > d.total) setActual(d.total)
  }, [actual, d.total])
  useEffect(() => {
    if (d.total && actual <= d.total) alCambiarDiapositiva?.(actual)
  }, [actual, d.total, alCambiarDiapositiva])

  // Últimos valores para los manejadores nativos (rueda, teclado) sin re-suscribirse.
  const ultimo = useRef({ vista, tam, base, actual, total: d.total, completa, miniaturas })
  ultimo.current = { vista, tam, base, actual, total: d.total, completa, miniaturas }

  // Si la pantalla cambia (giro, ventana) y el máximo nítido baja, se ajusta el zoom actual.
  useEffect(() => {
    setVista((v) =>
      v.escala > zoomMax + 0.001 ? acotar(v, ultimo.current.tam, ultimo.current.base) : v,
    )
  }, [zoomMax])

  useLayoutEffect(() => {
    const el = escenario.current
    if (!el) return
    const medir = () => setTam({ ancho: el.clientWidth, alto: el.clientHeight })
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [d.estado])

  const ir = useCallback((n: number) => {
    const total = ultimo.current.total
    if (!total) return
    const destino = Math.min(total, Math.max(1, n))
    if (destino === ultimo.current.actual) return
    setActual(destino)
    setVista(VISTA_INICIAL)
    setArrastre(0)
  }, [])

  useEffect(() => {
    d.asegurar(actual)
  }, [actual, d.asegurar]) // eslint-disable-line react-hooks/exhaustive-deps

  const precargar = useCallback(
    (n: number, urls: Urls | undefined, ancho: Ancho, prioridad: 'high' | 'low') => {
      if (!urls?.[ancho]) return () => {}
      const img = new Image()
      img.decoding = 'async'
      img.fetchPriority = prioridad
      const lista = () => {
        img.onload = null
        setCargadas((c) => ((c[n] ?? 0) >= ancho ? c : { ...c, [n]: ancho }))
        if (n === 1 && !primeraMedida.current) {
          primeraMedida.current = true
          // Evidencia del CA1: milisegundos desde que se abrió la página hasta ver la primera diapositiva.
          performance.mark('apollo:primera-diapositiva')
          if (raiz.current)
            raiz.current.dataset.primeraDiapositivaMs = String(Math.round(performance.now()))
        }
      }
      img.onload = lista
      img.src = urls[ancho]
      // DEF-183: si ya estaba descargada (la pidió index.html), se muestra en esta misma pasada.
      if (img.complete && img.naturalWidth) lista()
      return () => {
        img.onload = null
      }
    },
    [],
  )

  // Diapositiva actual en la resolución que hace falta (sube al ampliar).
  useEffect(() => {
    if (!base.ancho || (mostrado ?? 0) >= deseado) return
    return precargar(actual, urlsActual, deseado, 'high')
  }, [actual, urlsActual, deseado, mostrado, base.ancho, precargar])

  // Siguientes dos diapositivas en segundo plano: avanzar se siente instantáneo.
  // DEF-183: solo cuando la actual ya está en pantalla. Antes las tres se pedían a la
  // vez y en 4G las dos siguientes (unas 50 KB) le quitaban ancho de banda a la
  // primera, que es la que mide el CA1.
  useEffect(() => {
    if (!base.ancho || !mostrado) return
    const cancelar = [actual + 1, actual + 2].map((n) => {
      const urls = d.urls.get(n)
      const hojaN = d.diapositivas[n - 1]
      const ancho = elegirAncho(
        base.ancho,
        dpr,
        1,
        redLenta(),
        hojaN ? anchosDisponibles(urls, hojaN.ancho) : undefined,
      )
      return (cargadas[n] ?? 0) >= ancho ? () => {} : precargar(n, urls, ancho, 'low')
    })
    return () => cancelar.forEach((c) => c())
  }, [actual, d.urls, base.ancho, mostrado]) // eslint-disable-line react-hooks/exhaustive-deps

  // Aviso para girar el celular con diapositivas horizontales.
  useEffect(() => {
    if (!hoja) return
    let visto = false
    try {
      visto = sessionStorage.getItem(CLAVE_AVISO_GIRO) === '1'
    } catch {
      /* sin almacenamiento */
    }
    const vertical = window.matchMedia('(pointer: coarse) and (orientation: portrait)').matches
    setAvisoGiro(!visto && vertical && hoja.ancho > hoja.alto * 1.15)
  }, [hoja])
  function cerrarAvisoGiro() {
    setAvisoGiro(false)
    try {
      sessionStorage.setItem(CLAVE_AVISO_GIRO, '1')
    } catch {
      /* sin almacenamiento */
    }
  }

  // --- Zoom ---
  const zoom = useCallback((escala: number, punto: Punto = { x: 0, y: 0 }) => {
    const u = ultimo.current
    setVista(zoomEn(u.vista, escala, punto, u.tam, u.base))
  }, [])
  const relativo = (clientX: number, clientY: number): Punto => {
    const r = escenario.current!.getBoundingClientRect()
    return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 }
  }

  // Rueda: Ctrl/⌘ + rueda (o pellizco del trackpad) amplía; sin Ctrl y ampliado, desplaza.
  useEffect(() => {
    const el = escenario.current
    if (!el) return
    const rueda = (e: WheelEvent) => {
      const u = ultimo.current
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        const r = el.getBoundingClientRect()
        const punto = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
        // El ratón manda saltos grandes (~100 por clic); el pellizco del trackpad, pequeños y continuos.
        const sensibilidad = Math.abs(e.deltaY) >= 50 ? 0.002 : 0.01
        setVista(
          zoomEn(
            u.vista,
            u.vista.escala * Math.exp(-e.deltaY * sensibilidad),
            punto,
            u.tam,
            u.base,
          ),
        )
      } else if (u.vista.escala > 1) {
        e.preventDefault()
        setVista(
          acotar({ ...u.vista, x: u.vista.x - e.deltaX, y: u.vista.y - e.deltaY }, u.tam, u.base),
        )
      }
    }
    el.addEventListener('wheel', rueda, { passive: false })
    return () => el.removeEventListener('wheel', rueda)
  }, [d.estado])

  // --- Gestos táctiles y de ratón ---
  const punteros = useRef(new Map<number, Punto>())
  const inicio = useRef<{
    p: Punto
    vista: Vista
    t: number
    distancia?: number
    medio?: Punto
  } | null>(null)
  const ultimoToque = useRef<{ t: number; p: Punto } | null>(null)
  const ultimoTipo = useRef('mouse')

  function reiniciarInicio() {
    const ps = [...punteros.current.values()]
    if (ps.length === 1)
      inicio.current = { p: ps[0], vista: ultimo.current.vista, t: performance.now() }
    else if (ps.length >= 2) {
      const [a, b] = ps
      inicio.current = {
        p: a,
        vista: ultimo.current.vista,
        t: performance.now(),
        distancia: Math.hypot(a.x - b.x, a.y - b.y),
        medio: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      }
    } else inicio.current = null
  }
  function alPresionar(e: EventoPuntero<HTMLDivElement>) {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    // Los botones sobre la diapositiva (flechas laterales) no inician un gesto: con la
    // captura, el navegador entrega el clic del ratón al escenario y el botón no responde.
    if (sobreBoton(e.target)) return
    ultimoTipo.current = e.pointerType
    // La captura mantiene el gesto aunque el dedo salga del escenario; si el navegador la niega, el gesto sigue igual.
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* puntero ya liberado */
    }
    punteros.current.set(e.pointerId, relativo(e.clientX, e.clientY))
    reiniciarInicio()
    setGesto(true)
  }
  function alMover(e: EventoPuntero<HTMLDivElement>) {
    if (!punteros.current.has(e.pointerId) || !inicio.current) return
    punteros.current.set(e.pointerId, relativo(e.clientX, e.clientY))
    const ps = [...punteros.current.values()]
    const i = inicio.current
    const u = ultimo.current
    if (ps.length >= 2 && i.distancia && i.medio) {
      const [a, b] = ps
      const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const v = zoomEn(
        i.vista,
        i.vista.escala * (Math.hypot(a.x - b.x, a.y - b.y) / i.distancia),
        i.medio,
        u.tam,
        u.base,
      )
      setVista(
        acotar({ ...v, x: v.x + medio.x - i.medio.x, y: v.y + medio.y - i.medio.y }, u.tam, u.base),
      )
      return
    }
    const dx = ps[0].x - i.p.x,
      dy = ps[0].y - i.p.y
    if (i.vista.escala > 1.01)
      setVista(acotar({ ...i.vista, x: i.vista.x + dx, y: i.vista.y + dy }, u.tam, u.base))
    // Sin zoom, la diapositiva sigue al dedo (con resistencia) para anticipar el cambio.
    else if (Math.abs(dx) > Math.abs(dy)) setArrastre(dx * 0.6)
  }
  function alSoltar(e: EventoPuntero<HTMLDivElement>) {
    const p = punteros.current.get(e.pointerId)
    punteros.current.delete(e.pointerId)
    const i = inicio.current
    if (p && i && punteros.current.size === 0 && i.distancia === undefined) {
      const dx = p.x - i.p.x,
        dy = p.y - i.p.y
      const corto = performance.now() - i.t < 250 && Math.hypot(dx, dy) < 12
      if (i.vista.escala <= 1.01) {
        const dir = direccionDeslizar(dx, dy, ultimo.current.tam.ancho)
        if (dir) ir(ultimo.current.actual + dir)
      }
      // Doble toque en pantallas táctiles (el ratón usa dblclick).
      if (corto && e.pointerType !== 'mouse') {
        const prev = ultimoToque.current
        if (
          prev &&
          performance.now() - prev.t < 320 &&
          Math.hypot(prev.p.x - p.x, prev.p.y - p.y) < 30
        ) {
          const u = ultimo.current
          setVista(alternarZoom(u.vista, p, u.tam, u.base))
          ultimoToque.current = null
        } else ultimoToque.current = { t: performance.now(), p }
      }
    }
    setArrastre(0)
    reiniciarInicio()
    if (punteros.current.size === 0) setGesto(false)
  }

  // --- Pantalla completa ---
  /**
   * DEF-160: en iPhone (WebKit) un div no puede pedir pantalla completa, así que el
   * botón no hacía nada. Si el navegador no lo soporta o lo rechaza, el visor se
   * pone sobre todo lo demás con CSS (ver visor-diapositivas.css).
   */
  // Estable (lee el estado de `ultimo`): el manejador de teclado no se re-suscribe,
  // así que una versión nueva por render dejaría a la tecla F con la de la primera.
  const alternarCompleta = useCallback(async () => {
    if (ultimo.current.completa === 'css') return setCompleta('')
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen()
      } catch {
        /* ya salió por su cuenta */
      }
      return
    }
    const el = raiz.current
    if (el?.requestFullscreen) {
      try {
        await el.requestFullscreen()
        return
      } catch {
        /* el navegador puede negarlo: se usa el respaldo */
      }
    }
    setCompleta('css')
  }, [])

  // --- Teclado ---
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable]')
      )
        return
      const u = ultimo.current
      const acciones: Record<string, () => void> = {
        ArrowRight: () => ir(u.actual + 1),
        PageDown: () => ir(u.actual + 1),
        ' ': () => ir(u.actual + 1),
        ArrowLeft: () => ir(u.actual - 1),
        PageUp: () => ir(u.actual - 1),
        Home: () => ir(1),
        End: () => ir(u.total),
        '+': () => zoom(u.vista.escala * PASO_ZOOM),
        '=': () => zoom(u.vista.escala * PASO_ZOOM),
        '-': () => zoom(u.vista.escala / PASO_ZOOM),
        '0': () => setVista(VISTA_INICIAL),
        f: () => void alternarCompleta(),
        F: () => void alternarCompleta(),
        // DEF-160: Escape cierra las miniaturas y, si no hay, sale del respaldo de pantalla completa.
        Escape: () => {
          if (u.miniaturas) setMiniaturas(false)
          else if (u.completa === 'css') setCompleta('')
        },
      }
      const accion = acciones[e.key]
      if (!accion || ((e.ctrlKey || e.metaKey) && !['+', '=', '-', '0'].includes(e.key))) return
      e.preventDefault()
      accion()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [ir, zoom, alternarCompleta])

  useEffect(() => {
    // Solo la pantalla completa nativa se refleja aquí: el respaldo por CSS lo lleva el visor.
    const cambio = () =>
      setCompleta((m) => (document.fullscreenElement ? 'nativa' : m === 'nativa' ? '' : m))
    document.addEventListener('fullscreenchange', cambio)
    return () => document.removeEventListener('fullscreenchange', cambio)
  }, [])
  /**
   * DEF-160 (ronda 6): en un celular en horizontal, por mucho que la ventana del
   * curso se compacte, a la diapositiva le quedan unos 180 px de alto: igual o menos
   * que en vertical, así que no se lee y el consejo de girar el teléfono quedaba al
   * revés. Al girar, el visor pasa a ocupar la pantalla (lo mismo que hace el botón
   * de pantalla completa), que es donde la diapositiva se ve de verdad. Se sale con
   * el botón de la barra y no vuelve a entrar solo hasta el siguiente giro.
   */
  const giroEnPantallaCompleta = useRef(false)
  useEffect(() => {
    if (!integrado) return
    const girado = window.matchMedia(
      '(max-height: 560px) and (orientation: landscape) and (pointer: coarse)',
    )
    const aplicar = () => {
      if (girado.matches && !giroEnPantallaCompleta.current) {
        giroEnPantallaCompleta.current = true
        setCompleta((m) => m || 'css')
      } else if (!girado.matches) {
        giroEnPantallaCompleta.current = false
        // Al volver a vertical el visor regresa a su sitio dentro del curso.
        setCompleta((m) => (m === 'css' ? '' : m))
      }
    }
    aplicar()
    girado.addEventListener?.('change', aplicar)
    return () => girado.removeEventListener?.('change', aplicar)
  }, [integrado])

  /**
   * DEF-160 (ronda 5): dentro de la ventana del curso, en celular horizontal el visor
   * pedía 86dvh —más de lo que dejan libres el encabezado del curso, el título y el
   * pie— y la diapositiva quedaba por debajo de la zona visible: al abrir el módulo
   * no se veía. En vez de adivinar cuánto mide ese cromo (cambia con los avisos), el
   * visor mide en el navegador lo que queda hasta el final de la ventana del curso y
   * se queda con eso. Fuera de ese caso manda el CSS.
   */
  useLayoutEffect(() => {
    const el = raiz.current
    if (!integrado || !el) return
    const corta = window.matchMedia('(max-height: 560px) and (orientation: landscape)')
    let pedido = 0
    const medir = () => {
      pedido = 0
      if (!corta.matches || completa) return el.style.removeProperty('--visor-alto')
      const caja = el.getBoundingClientRect()
      // El pie de la ventana del curso queda fuera del cuerpo desplazable: ese es el límite.
      const cuerpo = el.closest('[data-modal-cuerpo]')?.getBoundingClientRect().bottom
      const limite = Math.min(cuerpo ?? Number.POSITIVE_INFINITY, window.innerHeight)
      const alto = Math.round(Math.max(144, limite - caja.top - 4))
      // Solo se escribe al cambiar: medir no puede disparar un ciclo de medidas.
      if (Math.abs(alto - (parseFloat(el.style.getPropertyValue('--visor-alto')) || 0)) > 1)
        el.style.setProperty('--visor-alto', `${alto}px`)
    }
    const programar = () => {
      if (!pedido) pedido = requestAnimationFrame(medir)
    }
    medir()
    const ro = new ResizeObserver(programar)
    if (el.parentElement) ro.observe(el.parentElement)
    window.addEventListener('resize', programar)
    window.addEventListener('orientationchange', programar)
    // iOS antiguo no tiene addEventListener en MediaQueryList: ahí basta con el resize.
    corta.addEventListener?.('change', programar)
    return () => {
      if (pedido) cancelAnimationFrame(pedido)
      ro.disconnect()
      window.removeEventListener('resize', programar)
      window.removeEventListener('orientationchange', programar)
      corta.removeEventListener?.('change', programar)
    }
  }, [integrado, completa, d.estado])

  // Mientras el visor ocupa la pantalla con el respaldo, la página de atrás no se desplaza.
  useEffect(() => {
    if (completa !== 'css') return
    document.body.dataset.visorCompleta = 'true'
    return () => {
      delete document.body.dataset.visorCompleta
    }
  }, [completa])

  const { asegurarTodas } = d
  useEffect(() => {
    if (miniaturas) asegurarTodas()
  }, [miniaturas, asegurarTodas])

  const porcentaje = Math.round(vista.escala * 100)
  const boton =
    'inline-flex size-10 shrink-0 items-center justify-center rounded-ds-control text-white/85 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-white [&_svg]:size-5'

  return (
    <div
      ref={raiz}
      // DEF-160: el alto (ventana baja en horizontal) y el respaldo de pantalla
      // completa se resuelven en visor-diapositivas.css.
      data-integrado={integrado ? 'true' : 'false'}
      data-completa={completa}
      className={cn(
        'visor-diapositivas flex flex-col bg-[#0b1220] font-sans text-white',
        integrado ? 'relative overflow-hidden rounded-xl' : 'fixed inset-0 z-40 h-dvh',
      )}
    >
      {/* Barra superior */}
      <header className="visor-barra flex h-14 shrink-0 items-center gap-2 border-b border-white/10 px-2 sm:px-4">
        {!integrado && (
          <a href={volverA} className={boton} aria-label="Volver">
            <ArrowLeft />
          </a>
        )}
        <div className="min-w-0 flex-1">
          <p className="visor-barra-titulo truncate text-sm font-medium">
            {d.titulo || 'Diapositivas'}
          </p>
          {d.total > 0 && (
            <p
              className="visor-barra-contador text-xs text-white/60 tabular-nums"
              aria-live="polite"
            >
              Diapositiva {actual} de {d.total}
            </p>
          )}
        </div>
        {d.total > 0 && (
          <>
            <button
              type="button"
              className={boton}
              onClick={() => setMiniaturas((m) => !m)}
              aria-pressed={miniaturas}
              aria-label="Ver todas las diapositivas"
              title="Ver todas"
            >
              <LayoutGrid />
            </button>
            <button
              type="button"
              className={boton}
              onClick={() => void alternarCompleta()}
              aria-label={completa ? 'Salir de pantalla completa' : 'Pantalla completa'}
              title="Pantalla completa (F)"
            >
              {completa ? <Minimize /> : <Maximize />}
            </button>
          </>
        )}
      </header>
      {d.total > 0 && (
        <div className="h-0.5 shrink-0 bg-white/10" aria-hidden>
          <div
            className="h-full bg-accent-on-dark transition-[width] duration-300"
            style={{ width: `${(actual / d.total) * 100}%` }}
          />
        </div>
      )}

      {/* Escenario */}
      {d.estado !== 'LISTO' ? (
        <Estado estado={d.estado} motivo={d.motivo} reintentar={d.reintentar} volverA={volverA} />
      ) : (
        <div
          ref={escenario}
          className={cn(
            'relative min-h-0 flex-1 touch-none select-none overflow-hidden',
            vista.escala > 1.01 ? (gesto ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in',
          )}
          onPointerDown={alPresionar}
          onPointerMove={alMover}
          onPointerUp={alSoltar}
          onPointerCancel={alSoltar}
          onDoubleClick={(e) => {
            // Dos clics rápidos en una flecha avanzan dos diapositivas, no amplían.
            if (ultimoTipo.current !== 'mouse' || sobreBoton(e.target)) return
            const u = ultimo.current
            setVista(alternarZoom(u.vista, relativo(e.clientX, e.clientY), u.tam, u.base))
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {hoja && base.ancho > 0 && (
            <div
              key={actual}
              className="absolute overflow-hidden bg-white shadow-2xl shadow-black/40 animate-in fade-in-0 duration-200"
              // Se cambia el tamaño real (no `scale`): así el navegador dibuja la imagen de 2560 px
              // a su resolución verdadera y el zoom no se ve borroso (CA2).
              style={{
                left: (tam.ancho - base.ancho * vista.escala) / 2 + vista.x + arrastre,
                top: (tam.alto - base.alto * vista.escala) / 2 + vista.y,
                width: base.ancho * vista.escala,
                height: base.alto * vista.escala,
                transition: gesto
                  ? 'none'
                  : 'left 220ms cubic-bezier(0.2, 0, 0, 1), top 220ms cubic-bezier(0.2, 0, 0, 1), width 220ms cubic-bezier(0.2, 0, 0, 1), height 220ms cubic-bezier(0.2, 0, 0, 1)',
              }}
            >
              {/* Vista previa diminuta y borrosa: aparece al instante mientras llega la imagen buena. */}
              {hoja.lqip && (
                <img
                  src={hoja.lqip}
                  alt=""
                  aria-hidden
                  draggable={false}
                  className="absolute inset-0 size-full scale-105 object-cover blur-md"
                />
              )}
              {mostrado && urlsActual && (
                <img
                  src={urlsActual[mostrado]}
                  alt={`Diapositiva ${actual} de ${d.total}`}
                  draggable={false}
                  className="absolute inset-0 size-full object-contain animate-in fade-in-0 duration-300"
                />
              )}
              {!mostrado && (
                <span
                  role="status"
                  className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs text-white"
                >
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
                  Cargando
                </span>
              )}
            </div>
          )}

          {/* Flechas laterales en PC */}
          <button
            type="button"
            className={cn(
              boton,
              'absolute left-3 top-1/2 hidden size-12 -translate-y-1/2 rounded-full bg-black/35 backdrop-blur sm:inline-flex',
            )}
            onClick={() => ir(actual - 1)}
            disabled={actual <= 1}
            aria-label="Diapositiva anterior"
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            className={cn(
              boton,
              'absolute right-3 top-1/2 hidden size-12 -translate-y-1/2 rounded-full bg-black/35 backdrop-blur sm:inline-flex',
            )}
            onClick={() => ir(actual + 1)}
            disabled={actual >= d.total}
            aria-label="Diapositiva siguiente"
          >
            <ChevronRight />
          </button>

          {/* DEF-231: el aviso se decide al cambiar de diapositiva; al girar lo oculta el CSS. */}
          {avisoGiro && (
            <div
              role="status"
              className="absolute inset-x-3 top-3 flex items-center gap-3 rounded-ds-card bg-black/70 px-3 py-2.5 text-sm backdrop-blur landscape:hidden"
            >
              <RotateCw className="size-5 shrink-0 text-accent-on-dark" aria-hidden />
              <p className="flex-1">Gira el celular para ver la diapositiva más grande.</p>
              <button
                type="button"
                className={cn(boton, 'size-8')}
                onClick={cerrarAvisoGiro}
                aria-label="Cerrar aviso"
              >
                <X />
              </button>
            </div>
          )}

          {vista.escala > 1.01 && (
            <p
              className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-xs tabular-nums"
              aria-hidden
            >
              {porcentaje}%
            </p>
          )}
        </div>
      )}

      {/* Miniaturas */}
      {miniaturas && d.total > 0 && (
        <Miniaturas
          total={d.total}
          actual={actual}
          urls={d.urls}
          lqips={d.diapositivas.map((x) => x.lqip)}
          onElegir={(n) => {
            ir(n)
            setMiniaturas(false)
          }}
        />
      )}

      {/* Barra inferior */}
      {d.estado === 'LISTO' && d.total > 0 && (
        <footer className="visor-pie flex h-16 shrink-0 items-center gap-1 border-t border-white/10 px-2 sm:gap-2 sm:px-4">
          <button
            type="button"
            className={boton}
            onClick={() => ir(actual - 1)}
            disabled={actual <= 1}
            aria-label="Diapositiva anterior"
          >
            <ChevronLeft />
          </button>
          <input
            type="range"
            min={1}
            max={d.total}
            value={actual}
            onChange={(e) => ir(Number(e.target.value))}
            aria-label="Ir a la diapositiva"
            aria-valuetext={`Diapositiva ${actual} de ${d.total}`}
            className="h-1 min-w-0 flex-1 cursor-pointer accent-accent-on-dark"
          />
          <span className="w-14 shrink-0 text-center text-sm tabular-nums text-white/80">
            {actual}/{d.total}
          </span>
          <button
            type="button"
            className={boton}
            onClick={() => ir(actual + 1)}
            disabled={actual >= d.total}
            aria-label="Diapositiva siguiente"
          >
            <ChevronRight />
          </button>
          <span className="mx-1 hidden h-6 w-px bg-white/15 sm:block" aria-hidden />
          <button
            type="button"
            className={cn(boton, 'hidden sm:inline-flex')}
            onClick={() => zoom(vista.escala / PASO_ZOOM)}
            disabled={vista.escala <= ZOOM_MIN + 0.01}
            aria-label="Alejar"
            title="Alejar (−)"
          >
            <ZoomOut />
          </button>
          {/* OBS-58: el tope del zoom también se ve en el celular, no solo en el tooltip. */}
          <span
            className={cn(
              'min-w-12 text-center text-xs tabular-nums text-white/70',
              vista.escala > 1.01 ? 'block' : 'hidden sm:block',
            )}
            aria-live="polite"
          >
            {porcentaje}%
            {vista.escala >= zoomMax - 0.01 && vista.escala > 1.01 && (
              <span className="ml-1 text-white/50">· máx.</span>
            )}
          </span>
          <button
            type="button"
            className={cn(boton, 'hidden sm:inline-flex')}
            onClick={() => zoom(vista.escala * PASO_ZOOM)}
            disabled={vista.escala >= zoomMax - 0.01}
            aria-label="Acercar"
            title={
              vista.escala >= zoomMax - 0.01
                ? `Máximo nítido: ${Math.round(zoomMax * 100)} %`
                : `Acercar (+) · máximo ${Math.round(zoomMax * 100)} %`
            }
          >
            <ZoomIn />
          </button>
          <button
            type="button"
            className={boton}
            onClick={() => setVista(VISTA_INICIAL)}
            disabled={vista.escala <= 1.01}
            aria-label="Ver diapositiva completa"
            title="Ajustar (0)"
          >
            <Scan />
          </button>
        </footer>
      )}
    </div>
  )
}

function Estado({
  estado,
  motivo,
  reintentar,
  volverA,
}: {
  estado: string
  motivo: string | null
  reintentar: () => void
  volverA: string
}) {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
      role="status"
    >
      {estado === 'ERROR' ? (
        <>
          <p className="font-medium">No se pueden mostrar estas diapositivas</p>
          <p className="max-w-[28rem] text-sm text-white/65">
            {motivo || 'Ocurrió un problema al cargarlas.'}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={reintentar}
              className="inline-flex h-10 items-center gap-2 rounded-ds-control bg-white px-4 text-sm font-medium text-[#0b1220] hover:bg-white/90"
            >
              <RefreshCw className="size-4" aria-hidden />
              Reintentar
            </button>
            <a
              href={volverA}
              className="inline-flex h-10 items-center rounded-ds-control px-4 text-sm text-white/80 hover:bg-white/10"
            >
              Volver
            </a>
          </div>
        </>
      ) : (
        <>
          <LoaderCircle className="size-8 animate-spin text-accent-on-dark" aria-hidden />
          <p className="font-medium">
            {estado === 'PROCESANDO'
              ? 'Estamos preparando las diapositivas'
              : 'Cargando diapositivas'}
          </p>
          {estado === 'PROCESANDO' && (
            <p className="max-w-[24rem] text-sm text-white/65">
              La presentación se está convirtiendo para verse igual en todos los dispositivos. Esta
              pantalla se actualizará sola.
            </p>
          )}
        </>
      )}
    </div>
  )
}

function Miniaturas({
  total,
  actual,
  urls,
  lqips,
  onElegir,
}: {
  total: number
  actual: number
  urls: Map<number, Urls>
  lqips: (string | undefined)[]
  onElegir: (n: number) => void
}) {
  const lista = useRef<HTMLOListElement>(null)
  useEffect(() => {
    lista.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [])
  return (
    <nav
      aria-label="Todas las diapositivas"
      className="shrink-0 border-t border-white/10 bg-black/40"
    >
      <ol
        ref={lista}
        className="flex gap-2 overflow-x-auto px-3 py-3 [scrollbar-color:rgba(255,255,255,0.25)_transparent] [scrollbar-width:thin]"
      >
        {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
          <li key={n} className="shrink-0">
            <button
              type="button"
              onClick={() => onElegir(n)}
              aria-current={n === actual}
              aria-label={`Ir a la diapositiva ${n}`}
              // Mientras llega la miniatura se ve su vista previa borrosa, no una caja vacía.
              style={lqips[n - 1] ? { backgroundImage: `url(${lqips[n - 1]})` } : undefined}
              className={cn(
                'relative block h-16 w-28 overflow-hidden rounded-md bg-white/10 bg-cover bg-center ring-2 transition sm:h-20 sm:w-36',
                n === actual ? 'ring-accent-on-dark' : 'ring-transparent hover:ring-white/40',
              )}
            >
              <img
                src={urls.get(n)?.[480] ?? lqips[n - 1] ?? undefined}
                alt=""
                loading="lazy"
                draggable={false}
                className={cn('size-full object-cover', !urls.get(n) && 'blur-sm')}
              />
              <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 text-[11px] tabular-nums">
                {n}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}
