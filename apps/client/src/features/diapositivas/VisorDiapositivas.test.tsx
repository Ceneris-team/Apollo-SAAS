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

test('DEF-160 (ronda 5): en horizontal el visor toma el alto que deja libre la ventana del curso', async () => {
  // iPhone 15 horizontal: la media query de ventana baja coincide.
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: /max-height: 560px/.test(consulta),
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
