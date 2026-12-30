// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { capsulasApi } from '../admin/capacitaciones/capsulas'
import { VisorDiapositivas } from './VisorDiapositivas'

vi.mock('../admin/capacitaciones/capsulas', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  capsulasApi: vi.fn(),
}))

const respuesta = {
  capsula: { id: 'k', titulo: 'EPP' },
  estado: 'LISTO',
  motivo: null,
  total: 2,
  anchos: [480, 1280, 2560, 5120],
  expiraEn: new Date(Date.now() + 7200_000).toISOString(),
  diapositivas: [1, 2].map((numero) => ({
    numero,
    pagina: numero,
    ancho: 5120,
    alto: 2880,
    lqip: 'data:image/webp;base64,AAAA',
    urls: { 480: 'u480', 1280: 'u1280', 2560: 'u2560', 5120: 'u5120' },
  })),
}

beforeEach(() => {
  vi.mocked(capsulasApi).mockResolvedValue(respuesta as never)
  // jsdom no trae ninguna de las dos; el visor solo las consulta.
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
  delete document.body.dataset.visorCompleta
})

function visor(integrado = true) {
  return render(<VisorDiapositivas cursoId="c" capsulaId="k" volverA="/x" integrado={integrado} />)
}

/** El div raíz del visor, el que lleva las marcas que usa visor-diapositivas.css. */
const raiz = () => document.querySelector<HTMLElement>('.visor-diapositivas')!

test('DEF-160: el visor marca si está integrado para que el CSS le dé el alto disponible', async () => {
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  expect(raiz().dataset.integrado).toBe('true')
  // Sin alto fijo en las clases: lo pone el CSS, que en horizontal usa el disponible.
  expect(raiz().className).not.toMatch(/h-\[clamp/)
  // Las barras llevan su marca para poder compactarse en una ventana baja.
  expect(document.querySelector('.visor-barra')).toBeTruthy()
  expect(document.querySelector('.visor-pie')).toBeTruthy()
  expect(document.querySelector('.visor-barra-contador')).toBeTruthy()
})

test('DEF-160 (ronda 5): con poca altura el visor toma el alto que deja libre la ventana del curso', async () => {
  // Ventana baja y apaisada con ratón (Edge a 812 × 375): el visor se queda dentro
  // del curso y toma el alto que le dejan. Con pantalla táctil pasa a pantalla
  // completa, que es el caso de la prueba de la ronda 6.
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: /max-height: 560px/.test(consulta) && !/pointer: coarse/.test(consulta),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  vi.stubGlobal('innerHeight', 393)
  // El visor cuelga del cuerpo de la ventana del curso, debajo de su encabezado.
  const cuerpo = document.createElement('div')
  cuerpo.dataset.modalCuerpo = ''
  document.body.append(cuerpo)
  cuerpo.getBoundingClientRect = () => ({ bottom: 353, top: 40 }) as DOMRect
  render(
    <div>
      <VisorDiapositivas cursoId="c" capsulaId="k" volverA="/x" integrado />
    </div>,
    { container: cuerpo },
  )
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  // jsdom no hace layout: se simula que el visor empieza a 150 px del borde.
  raiz().getBoundingClientRect = () => ({ top: 150, bottom: 150 }) as DOMRect
  fireEvent(window, new Event('resize'))
  // 353 (fin del cuerpo visible) − 150 (dónde empieza) − 4 de margen.
  await waitFor(() => expect(raiz().style.getPropertyValue('--visor-alto')).toBe('199px'))
})

test('DEF-160 (ronda 6): al girar el celular el visor del curso ocupa la pantalla', async () => {
  const oyentes: (() => void)[] = []
  let horizontal = false
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    get matches() {
      return /pointer: coarse/.test(consulta)
        ? horizontal
        : /max-height/.test(consulta) && horizontal
    },
    addEventListener: (_: string, fn: () => void) => oyentes.push(fn),
    removeEventListener: () => {},
  }))
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  // En vertical, el visor va dentro de la ventana del curso.
  expect(raiz().dataset.completa).toBe('')

  horizontal = true
  oyentes.forEach((fn) => fn())
  await waitFor(() => expect(raiz().dataset.completa).toBe('css'))

  // Se puede volver a la ventana del curso sin desgirar, y no vuelve a entrar solo.
  fireEvent.click(screen.getByRole('button', { name: 'Salir de pantalla completa' }))
  await waitFor(() => expect(raiz().dataset.completa).toBe(''))
  oyentes.forEach((fn) => fn())
  await new Promise((r) => setTimeout(r, 0))
  expect(raiz().dataset.completa).toBe('')

  // Al volver a vertical se deshace solo.
  horizontal = false
  oyentes.forEach((fn) => fn())
  await waitFor(() => expect(raiz().dataset.completa).toBe(''))
})

test('DEF-160 (ronda 6): en PC (sin pantalla táctil) no se mete solo en pantalla completa', async () => {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    // Ventana baja y apaisada, pero con ratón: manda el visor dentro del curso.
    matches: /max-height/.test(consulta) && !/pointer: coarse/.test(consulta),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  expect(raiz().dataset.completa).toBe('')
})

test('DEF-160 (ronda 5): en vertical o en PC manda el CSS, no una medida', async () => {
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  expect(raiz().style.getPropertyValue('--visor-alto')).toBe('')
})

test('DEF-160: sin requestFullscreen (iPhone) la pantalla completa usa el respaldo por CSS', async () => {
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  // jsdom, como WebKit en iPhone, no da requestFullscreen a un div.
  expect((raiz() as Partial<HTMLElement>).requestFullscreen).toBeUndefined()
  expect(raiz().dataset.completa).toBe('')

  fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }))
  await waitFor(() => expect(raiz().dataset.completa).toBe('css'))
  // La página de atrás no se desplaza mientras tanto.
  expect(document.body.dataset.visorCompleta).toBe('true')
  // Y hay un botón visible para salir.
  expect(screen.getByRole('button', { name: 'Salir de pantalla completa' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Salir de pantalla completa' }))
  await waitFor(() => expect(raiz().dataset.completa).toBe(''))
  expect(document.body.dataset.visorCompleta).toBeUndefined()
})

test('DEF-160: Escape sale del respaldo de pantalla completa', async () => {
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }))
  await waitFor(() => expect(raiz().dataset.completa).toBe('css'))

  fireEvent.keyDown(window, { key: 'Escape' })
  await waitFor(() => expect(raiz().dataset.completa).toBe(''))
  expect(document.body.dataset.visorCompleta).toBeUndefined()
})

test('DEF-160: la tecla F también sale del respaldo de pantalla completa', async () => {
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  fireEvent.keyDown(window, { key: 'f' })
  await waitFor(() => expect(raiz().dataset.completa).toBe('css'))

  // El manejador de teclado no se re-suscribe: si no leyera el estado actual,
  // volvería a intentar entrar en lugar de salir.
  fireEvent.keyDown(window, { key: 'f' })
  await waitFor(() => expect(raiz().dataset.completa).toBe(''))
  expect(document.body.dataset.visorCompleta).toBeUndefined()
})

test('DEF-160: con pantalla completa nativa no se usa el respaldo', async () => {
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  const pedida = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(raiz(), 'requestFullscreen', { value: pedida, configurable: true })

  fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }))
  await waitFor(() => expect(pedida).toHaveBeenCalled())
  expect(raiz().dataset.completa).toBe('')
  expect(document.body.dataset.visorCompleta).toBeUndefined()
})

test('DEF-160: si el navegador rechaza la pantalla completa, se cae al respaldo', async () => {
  visor()
  await waitFor(() => expect(screen.getByText('EPP')).toBeTruthy())
  Object.defineProperty(raiz(), 'requestFullscreen', {
    value: vi.fn().mockRejectedValue(new Error('denegada')),
    configurable: true,
  })

  fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }))
  await waitFor(() => expect(raiz().dataset.completa).toBe('css'))
})

test('DEF-231: el aviso de girar sale en vertical y el CSS lo oculta en horizontal', async () => {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: /orientation: portrait/.test(consulta),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  visor()
  const texto = await screen.findByText('Gira el celular para ver la diapositiva más grande.')
  expect(texto.closest('[role="status"]')!.classList.contains('landscape:hidden')).toBe(true)
})

test('DEF-183: en un enlace directo, el primer dibujo ya trae las diapositivas y no las repite', async () => {
  vi.stubGlobal('fetch', async () => Response.json(respuesta))
  const { precargarPrimeraDiapositiva, primeraRespuesta } = await import('./precargaVisor')
  precargarPrimeraDiapositiva('c', 'k')
  await waitFor(() => expect(primeraRespuesta('c', 'k')).toBeTruthy())
  visor()
  // Sin waitFor: no pasa por «cargando».
  expect(screen.getByText('EPP')).toBeTruthy()
  expect(screen.getByText('Diapositiva 1 de 2')).toBeTruthy()
  expect(capsulasApi).not.toHaveBeenCalled()
  // Solo sirve una vez: al volver a abrir el módulo se consulta a la API.
  cleanup()
  visor()
  await waitFor(() => expect(capsulasApi).toHaveBeenCalledTimes(1))
})

test('las flechas laterales no inician el arrastre: capturar el puntero les quitaba el clic', async () => {
  // jsdom no trae setPointerCapture ni reproduce su efecto en el clic: se comprueba que no se pida.
  const captura = vi.fn()
  const previa = Object.getOwnPropertyDescriptor(Element.prototype, 'setPointerCapture')
  Object.defineProperty(Element.prototype, 'setPointerCapture', {
    configurable: true,
    value: captura,
  })
  try {
    visor()
    // La primera es la lateral, sobre la diapositiva; la segunda, la de la barra inferior.
    const [lateral] = await screen.findAllByRole('button', { name: 'Diapositiva siguiente' })
    const escenario = lateral.parentElement!

    fireEvent.pointerDown(lateral, { button: 0, pointerId: 1, pointerType: 'mouse' })
    expect(captura).not.toHaveBeenCalled()
    fireEvent.click(lateral)
    fireEvent.doubleClick(lateral)
    expect(screen.getByText('2/2')).toBeTruthy()
    expect(screen.getByText('100%')).toBeTruthy()

    // Fuera de los botones, el arrastre sigue capturando el puntero.
    fireEvent.pointerDown(escenario, { button: 0, pointerId: 1, pointerType: 'mouse' })
    expect(captura).toHaveBeenCalledOnce()
  } finally {
    if (previa) Object.defineProperty(Element.prototype, 'setPointerCapture', previa)
    else Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  }
})
