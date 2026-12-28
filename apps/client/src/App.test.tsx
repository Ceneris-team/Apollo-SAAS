// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const montajes = vi.hoisted(() => vi.fn())
vi.mock('./features/trabajador/CursoModulosPage', () => ({
  CursoModulosPage: ({ capsulaInicial }: { capsulaInicial?: string }) => {
    useEffect(() => montajes(), [])
    return <p>Curso con {capsulaInicial}</p>
  },
}))
vi.mock('./features/diapositivas/VisorDiapositivasPage', () => ({
  default: () => <p>Visor</p>,
  VisorDiapositivasPage: () => <p>Visor</p>,
}))

const CURSO = '11111111-1111-4111-8111-111111111111'
const CAPSULA = '22222222-2222-4222-8222-222222222222'
const USUARIO = {
  id: 'u',
  username: 'demo',
  email: null,
  role: 'TRABAJADOR',
  tenantId: 'e',
  companySubdomain: null,
  debeCambiarPassword: false,
}
const VERIFICANDO = 'Verificando tu sesión…'
let responderSesion: (r: Response) => void
let red: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.resetModules()
  montajes.mockClear()
  sessionStorage.clear()
  window.history.replaceState(
    null,
    '',
    `/trabajador/capacitaciones/${CURSO}/capsulas/${CAPSULA}/diapositivas`,
  )
  const sesion = new Promise<Response>((r) => (responderSesion = r))
  red = vi.fn((url: string) =>
    url === '/api/auth/me'
      ? sesion.then((r) => r.clone())
      : Promise.resolve(Response.json({}, { status: 404 })),
  )
  vi.stubGlobal('fetch', red)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function abrir(guardado?: object) {
  if (guardado) sessionStorage.setItem('apollo-usuario-sesion', JSON.stringify(guardado))
  // Igual que main.tsx: la pantalla del curso ya está descargada cuando se monta la app.
  const { prepararCursoDirecto } = await import('./features/trabajador/cursoDirecto')
  await prepararCursoDirecto(CURSO)
  const { default: App } = await import('./App')
  return render(<App />)
}

test('DEF-183: con sesión guardada, el curso sale en el primer render, sin esperas', async () => {
  await abrir(USUARIO)
  // Sin waitFor: ni «Verificando tu sesión…» ni «Cargando…» llegan a pintarse.
  expect(screen.getByText(`Curso con ${CAPSULA}`)).toBeTruthy()
  expect(screen.queryByText(VERIFICANDO)).toBeNull()
  expect(screen.queryByText('Cargando…')).toBeNull()
})

test('DEF-183: al confirmarse la sesión, el curso no se vuelve a montar', async () => {
  await abrir(USUARIO)
  responderSesion(Response.json({ ...USUARIO, username: 'confirmado' }))
  await waitFor(() =>
    expect(sessionStorage.getItem('apollo-usuario-sesion')).toContain('confirmado'),
  )
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.getByText(`Curso con ${CAPSULA}`)).toBeTruthy()
  expect(montajes).toHaveBeenCalledTimes(1)
})

test.each([
  ['sin sesión guardada (pestaña nueva)', undefined],
  ['con la contraseña por cambiar', { ...USUARIO, debeCambiarPassword: true }],
  ['con otro rol', { ...USUARIO, role: 'SUPERVISOR' }],
])('DEF-183: %s, espera a comprobar la sesión', async (_caso, guardado) => {
  await abrir(guardado)
  expect(screen.getByText(VERIFICANDO)).toBeTruthy()
  expect(montajes).not.toHaveBeenCalled()
})

test('DEF-183: en una pestaña nueva con la sesión ya recibida, sale en el primer render', async () => {
  responderSesion(Response.json(USUARIO))
  await abrir()
  expect(screen.getByText(`Curso con ${CAPSULA}`)).toBeTruthy()
  expect(screen.queryByText(VERIFICANDO)).toBeNull()
})

test('DEF-183: en una pestaña nueva, el curso sale en cuanto responde la sesión', async () => {
  await abrir()
  responderSesion(Response.json(USUARIO))
  expect(await screen.findByText(`Curso con ${CAPSULA}`)).toBeTruthy()
})

test('DEF-183: si la sesión guardada ya venció, se cierra y se olvida el usuario', async () => {
  await abrir(USUARIO)
  responderSesion(Response.json({}, { status: 401 }))
  await waitFor(() =>
    expect(red).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    ),
  )
  expect(sessionStorage.getItem('apollo-usuario-sesion')).toBeNull()
})
