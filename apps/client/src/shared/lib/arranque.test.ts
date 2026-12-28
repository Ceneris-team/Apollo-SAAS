// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import html from '../../../index.html?raw'

/** DEF-183 (HU-20 · CA1): el guion de index.html que adelanta las consultas del visor. */
const guion = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((m) => m[1])
  .find((texto) => texto.includes('__apolloPrecargas'))!

const C = '11111111-1111-4111-8111-111111111111'
const K = '22222222-2222-4222-8222-222222222222'
type Ventana = Window & {
  __apolloPrecargas?: Record<string, Promise<Response>>
}
const ventana = window as Ventana

const vencida = () => Response.json({}, { status: 401, headers: { 'X-Auth-Refresh': 'required' } })
let sesionViva: boolean
let renovar: () => Promise<Response>
let red: ReturnType<typeof vi.fn>
const pedidos = (ruta: string) => red.mock.calls.filter(([url]) => url === ruta).length

function arrancar() {
  new Function(guion)()
  return Promise.all(Object.values(ventana.__apolloPrecargas ?? {}))
}

beforeEach(() => {
  sesionViva = false
  renovar = async () => {
    sesionViva = true
    return Response.json({})
  }
  red = vi.fn(async (url: string) =>
    url === '/api/auth/refresh' ? renovar() : sesionViva ? Response.json({}) : vencida(),
  )
  vi.stubGlobal('fetch', red)
  window.history.replaceState(
    null,
    '',
    `/trabajador/capacitaciones/${C}/capsulas/${K}/diapositivas`,
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'locks')
  delete ventana.__apolloPrecargas
  document.body.innerHTML = ''
  window.history.replaceState(null, '', '/')
})

test('DEF-183: con el acceso vencido renueva una sola vez y repite las cuatro consultas', async () => {
  const respuestas = await arrancar()
  expect(respuestas.map((r) => r.status)).toEqual([200, 200, 200, 200])
  expect(pedidos('/api/auth/refresh')).toBe(1)
  expect(pedidos('/api/auth/me')).toBe(2)
})

test('DEF-183: con la sesión vigente no renueva ni repite nada', async () => {
  sesionViva = true
  await arrancar()
  expect(red).toHaveBeenCalledTimes(4)
  expect(pedidos('/api/auth/refresh')).toBe(0)
})

test.each([
  ['la rechaza', async () => Response.json({}, { status: 401 })],
  ['no responde', async () => Promise.reject(new TypeError('sin red'))],
])('DEF-183: si la API %s, entrega el 401 y no insiste', async (_caso, respuesta) => {
  renovar = respuesta
  const respuestas = await arrancar()
  expect(respuestas.map((r) => r.status)).toEqual([401, 401, 401, 401])
  expect(pedidos('/api/auth/refresh')).toBe(1)
  expect(pedidos('/api/auth/me')).toBe(1)
})

test('DEF-183: un 401 o 403 que no pide renovar se entrega tal cual', async () => {
  red.mockImplementation(async (url: string) =>
    Response.json({}, { status: url === '/api/auth/me' ? 401 : 403 }),
  )
  const respuestas = await arrancar()
  expect(respuestas.map((r) => r.status).sort()).toEqual([401, 403, 403, 403])
  expect(red).toHaveBeenCalledTimes(4)
})

test('DEF-183: espera su turno entre pestañas antes de renovar (DEF-235)', async () => {
  let darTurno = () => {}
  const turno = new Promise<void>((resolver) => (darTurno = resolver))
  const request = vi.fn((_nombre: string, tarea: () => Promise<Response>) => turno.then(tarea))
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
  const listo = arrancar()
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  expect(request.mock.calls[0][0]).toBe('apollo-renovar-sesion')
  expect(pedidos('/api/auth/refresh')).toBe(0)
  darTurno()
  expect((await listo).every((r) => r.ok)).toBe(true)
  expect(pedidos('/api/auth/refresh')).toBe(1)
})

/** La primera diapositiva en la pantalla de carga. */
const DIAPOSITIVAS = {
  estado: 'LISTO',
  total: 12,
  diapositivas: [{ numero: 1, urls: { 480: '/u480', 960: '/u960' } }],
}
const curso = (extra = {}) => ({
  id: C,
  capsulas: [
    { id: 'previa', tipo: 'VIDEO' },
    { id: K, tipo: 'DIAPOSITIVAS' },
  ],
  videosCompletados: ['previa'],
  ...extra,
})
const capa = () => document.querySelector('.apollo-primera')

async function abrirCon({
  usuario = {},
  mio = {},
  recorrido = {},
}: {
  usuario?: object
  mio?: object
  recorrido?: object
}) {
  red.mockImplementation(async (url: string) =>
    Response.json(
      url === '/api/auth/me'
        ? { role: 'TRABAJADOR', debeCambiarPassword: false, ...usuario }
        : url === '/api/mis-capacitaciones'
          ? { capacitaciones: [{ id: C, estado: 'EN_CURSO', ...mio }] }
          : url.startsWith('/api/mis-capacitaciones/')
            ? curso(recorrido)
            : DIAPOSITIVAS,
    ),
  )
  document.body.innerHTML = '<div id="root"><div class="apollo-arranque"></div></div>'
  // jsdom no descarga imágenes: se avisa que cargó en cuanto se le pone la dirección.
  vi.stubGlobal('Image', function () {
    const img = document.createElement('img')
    Object.defineProperty(img, 'src', {
      set: () => queueMicrotask(() => img.onload?.(new Event('load'))),
    })
    return img
  })
  new Function(guion)()
  await (ventana as Ventana & { __apolloPrimera?: Promise<unknown> }).__apolloPrimera
}

test('DEF-183: muestra la primera diapositiva sin esperar a la aplicación', async () => {
  await abrirCon({})
  expect(capa()?.querySelector('img')?.alt).toBe('Diapositiva 1 de 12')
})

test.each([
  ['la cuenta no es de un trabajador', { usuario: { role: 'SUPERVISOR' } }],
  ['debe cambiar la contraseña', { usuario: { debeCambiarPassword: true } }],
  ['el curso es de solo consulta', { mio: { soloConsulta: true } }],
  ['el curso ya está aprobado', { mio: { estado: 'APROBADA' } }],
  ['el curso no es suyo', { mio: { id: 'otro' } }],
  ['el módulo anterior está pendiente', { recorrido: { videosCompletados: [] } }],
  [
    'quedó en otra diapositiva',
    { recorrido: { puntoGuardado: { completadas: [], posiciones: { [K]: { diapositiva: 5 } } } } },
  ],
  [
    'ya lo completó y no se puede retroceder',
    {
      recorrido: {
        puntoGuardado: { completadas: [K] },
        opcionesReproductor: { permitirRetroceder: false },
      },
    },
  ],
])('DEF-183: no adelanta la diapositiva si %s', async (_caso, datos) => {
  await abrirCon(datos)
  expect(capa()).toBeNull()
})

test('DEF-183: se retira cuando el visor muestra la suya, no con otra imagen', async () => {
  await abrirCon({})
  document.body.insertAdjacentHTML(
    'beforeend',
    '<img alt="Logo"><div class="visor-diapositivas"><img alt="Diapositiva 1 de 12"></div>',
  )
  document.querySelector('img[alt="Logo"]')!.dispatchEvent(new Event('load'))
  expect(capa()).toBeTruthy()
  // El visor aparece con un fundido: hasta que termina, la de la carga lo tapa.
  let terminar = () => {}
  const visor = document.querySelector<HTMLElement>('.visor-diapositivas')!
  visor.getAnimations = () =>
    [{ finished: new Promise<void>((r) => (terminar = r)) }] as unknown as Animation[]
  visor.querySelector('img')!.dispatchEvent(new Event('load'))
  await new Promise((r) => setTimeout(r, 20))
  expect(capa()).toBeTruthy()
  terminar()
  await vi.waitFor(() => expect(capa()).toBeNull())
})

test('DEF-183: se retira al tocarla y, como tope, a los 3 s de arrancar la aplicación', async () => {
  await abrirCon({})
  capa()!.dispatchEvent(new Event('pointerdown'))
  expect(capa()).toBeNull()

  await abrirCon({})
  vi.useFakeTimers()
  try {
    document.getElementById('root')!.innerHTML = '<p>Curso</p>'
    await vi.advanceTimersByTimeAsync(2900)
    expect(capa()).toBeTruthy()
    await vi.advanceTimersByTimeAsync(200)
    expect(capa()).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

test('DEF-183: los trozos de la aplicación salen después de pedir la imagen', async () => {
  const conTrozos = ventana as Ventana & { __apolloTrozos?: string[] }
  conTrozos.__apolloTrozos = ['/assets/visor.js']
  const trozos = () => document.head.querySelectorAll('link[rel="modulepreload"]')
  try {
    const listo = abrirCon({})
    expect(red).toHaveBeenCalled()
    expect(trozos()).toHaveLength(0)
    await listo
    expect(trozos()).toHaveLength(1)
  } finally {
    delete conTrozos.__apolloTrozos
    trozos().forEach((trozo) => trozo.remove())
  }
})
