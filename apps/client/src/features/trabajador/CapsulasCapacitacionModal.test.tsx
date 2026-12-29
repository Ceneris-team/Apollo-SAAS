// @vitest-environment jsdom
import {
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { CapsulasCapacitacionModal } from './CapsulasCapacitacionModal'
import { apiFetch, obtenerUsuarioSesion } from '../../shared/lib/sesion'

// Con toda la suite en paralelo el juego tarda más en montarse: se espera hasta 5 s.
configure({ asyncUtilTimeout: 5000 })

vi.mock('../../shared/lib/sesion', () => ({
  apiFetch: vi.fn(),
  obtenerUsuarioSesion: vi.fn(() => null),
  RUTA_PERFIL: '/perfil',
}))
// Las secciones se cargan con lazy(): con la suite completa en paralelo, el primer
// import puede tardar más que el segundo de espera por defecto de Testing Library.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 20_000 })
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.mocked(obtenerUsuarioSesion).mockReturnValue(null)
  localStorage.clear()
})

test.each([true, false])(
  'recupera el avance al reabrir con retroceso y repetición configurados en %s',
  async (permitido) => {
    const cursoId = `curso-${permitido}`
    vi.mocked(obtenerUsuarioSesion).mockReturnValue({
      id: 'qa',
      email: null,
      username: 'qa',
      role: 'TRABAJADOR',
      tenantId: 'empresa',
      companySubdomain: null,
      debeCambiarPassword: false,
    })
    const opciones = { permitirRetroceder: permitido, permitirRepetirJuegos: permitido }
    let resultadoAnterior:
      | { passed: boolean; score: number; maxScore: number; review: []; answers: string[] }
      | undefined
    let puntoGuardado: unknown
    vi.mocked(apiFetch).mockImplementation(async (path, peticion) => {
      if (path.endsWith('/capsulas'))
        return Response.json({
          id: cursoId,
          titulo: 'Curso de reapertura',
          versionRecorrido: '1:1',
          puntoGuardado,
          opcionesReproductor: opciones,
          juegosCompletados: resultadoAnterior ? ['orden'] : [],
          capsulas: [
            { id: 'intro', titulo: 'Introducción', tipo: 'DIAPOSITIVAS', pantalla: true },
            { id: 'orden', titulo: 'Ordenar', tipo: 'JUEGO' },
          ],
        })
      if (path.endsWith('/pantalla'))
        return Response.json({
          titulo: 'Introducción',
          contenido: { texto: 'Introducción del curso.' },
          preguntas: [],
        })
      if (path.endsWith('/juego'))
        return Response.json({
          revisionId: 'revision',
          resultadoAnterior,
          payload: {
            templateId: 'drag_drop_blocks',
            version: '1.0',
            config: { pointsPerHit: 1, passingScore: 3, requireCompletion: true },
            data: {
              steps: [
                { id: 'x', texto: 'Uno' },
                { id: 'y', texto: 'Dos' },
                { id: 'z', texto: 'Tres' },
              ],
            },
          },
        })
      if (path.endsWith('/intentos')) {
        resultadoAnterior = {
          passed: true,
          score: 3,
          maxScore: 3,
          review: [],
          answers: ['x', 'y', 'z'],
        }
        return Response.json({ resultado: resultadoAnterior })
      }
      if (path.endsWith('/avance')) {
        puntoGuardado = JSON.parse(String(peticion?.body))
        return Response.json({ guardado: true })
      }
      throw new Error(path)
    })
    const curso = { id: cursoId }
    const cerrar = vi.fn()
    const { rerender } = render(
      <CapsulasCapacitacionModal capacitacion={curso} onCerrar={cerrar} />,
    )
    expect(await screen.findByText('Introducción del curso.')).toBeTruthy()
    await waitFor(() => expect(screen.getByRole('progressbar')).toHaveProperty('value', 1))
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Verificar orden' }))
    await waitFor(() => expect(screen.getByRole('progressbar')).toHaveProperty('value', 2))
    rerender(<CapsulasCapacitacionModal capacitacion={null} onCerrar={cerrar} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(<CapsulasCapacitacionModal capacitacion={curso} onCerrar={cerrar} />)
    expect(await screen.findByText('Aprobado · 3 de 3 puntos')).toBeTruthy()
    expect(screen.getByRole('progressbar')).toHaveProperty('value', 2)
    const anterior = screen.queryByRole('button', { name: 'Anterior' })
    const repetir = screen.queryByRole('button', { name: 'Volver a jugar' })
    if (permitido) {
      expect(anterior).toHaveProperty('disabled', false)
      expect(repetir).toBeTruthy()
      fireEvent.click(repetir!)
      expect(await screen.findByRole('button', { name: 'Verificar orden' })).toBeTruthy()
    } else {
      expect(anterior).toBeNull()
      expect(repetir).toBeNull()
      expect(screen.getByRole('button', { name: /1. Introducción/ })).toHaveProperty(
        'disabled',
        true,
      )
    }
  },
)

test('bloquea el enlace directo si una sección anterior está pendiente y habilita la evaluación final al calificar', async () => {
  let sinConexion = true
  const guardadas = new Set<string>()
  vi.mocked(apiFetch).mockImplementation(async (path, opciones) => {
    if (path.endsWith('/capsulas'))
      return Response.json({
        id: 'demo',
        titulo: 'Curso demo',
        versionRecorrido: '1:1',
        preguntasSueltas: 2,
        capsulas: [
          { id: 'intro', titulo: 'Antes de iniciar', tipo: 'DIAPOSITIVAS', pantalla: true },
          { id: 'orden', titulo: 'Ordenar pasos', tipo: 'JUEGO' },
        ],
      })
    if (path.endsWith('/intro/pantalla'))
      return Response.json({
        titulo: 'Antes de iniciar',
        contenido: { texto: 'Lee la introducción.' },
        preguntas: [],
      })
    if (path.endsWith('/juego'))
      return Response.json({
        revisionId: 'revision',
        titulo: 'Ordenar pasos',
        payload: {
          templateId: 'drag_drop_blocks',
          version: '1.0',
          config: { pointsPerHit: 1, passingScore: 3, requireCompletion: true },
          data: {
            steps: [
              { id: 'x', texto: 'Cortar' },
              { id: 'y', texto: 'Bloquear' },
              { id: 'z', texto: 'Verificar' },
            ],
          },
        },
      })
    if (path.endsWith('/intentos'))
      return Response.json({
        resultado: { passed: true, score: 3, maxScore: 3, review: [], answers: ['x', 'y', 'z'] },
      })
    if (path.endsWith('/avance')) {
      const punto = JSON.parse(String(opciones?.body))
      for (const id of punto.completadas) guardadas.add(id)
      return Response.json({ guardado: true })
    }
    // El examen exige el avance guardado y devuelve las preguntas sin las correctas.
    if (path.endsWith('/demo/examen')) {
      if (sinConexion) throw new TypeError('Failed to fetch')
      if (!guardadas.has('intro') || !guardadas.has('orden'))
        return Response.json({ message: 'Completa los módulos.' }, { status: 409 })
      return Response.json({
        preguntas: [
          {
            id: 'libre',
            enunciado: '¿Qué equipo protege la cabeza?',
            tipo: 'OPCION_UNICA',
            opciones: [
              { id: 'x', texto: 'Casco' },
              { id: 'y', texto: 'Guantes' },
            ],
          },
          {
            id: 'segunda',
            enunciado: '¿Qué protege las manos?',
            tipo: 'OPCION_UNICA',
            opciones: [
              { id: 'guantes', texto: 'Guantes' },
              { id: 'lentes', texto: 'Lentes' },
            ],
          },
        ],
      })
    }
    if (path.endsWith('/finalizar'))
      return Response.json({ nota: 18.33, aprobada: true, codigo: 'codigo-demo' })
    throw new Error(path)
  })
  const cerrar = vi.fn()
  const verResultado = vi.fn()
  render(
    <CapsulasCapacitacionModal
      capacitacion={{ id: 'demo', capsulaId: 'orden' }}
      onCerrar={cerrar}
      onVerResultado={verResultado}
    />,
  )
  const modal = await screen.findByRole('dialog', { name: 'Curso demo' })
  const dentro = within(modal)
  expect(await dentro.findByText('Lee la introducción.')).toBeTruthy()
  await waitFor(() => expect(dentro.getByRole('progressbar')).toHaveProperty('value', 1))
  fireEvent.click(dentro.getByRole('button', { name: 'Expandir reproductor' }))
  expect(modal.classList.contains('curso-flotante-expandido')).toBe(true)
  fireEvent.click(dentro.getByRole('button', { name: 'Restaurar tamaño' }))
  expect(modal.classList.contains('curso-flotante-expandido')).toBe(false)
  fireEvent.click(dentro.getByRole('button', { name: 'Siguiente' }))
  expect(await dentro.findByText('Paso 2 de 3')).toBeTruthy()
  expect(dentro.getByRole('button', { name: 'Siguiente' })).toHaveProperty('disabled', true)
  fireEvent.click(await dentro.findByRole('button', { name: 'Verificar orden' }))
  expect(await dentro.findByText('Aprobado · 3 de 3 puntos')).toBeTruthy()
  expect(dentro.queryByRole('button', { name: 'Volver a jugar' })).toBeNull()
  expect(dentro.getByRole('progressbar')).toHaveProperty('value', 2)
  fireEvent.click(within(modal).getByRole('button', { name: 'Siguiente' }))
  expect(await dentro.findByRole('heading', { name: 'Evaluación final' })).toBeTruthy()
  expect(
    await dentro.findByText('Sin conexión. Comprueba tu red y vuelve a intentarlo.'),
  ).toBeTruthy()
  expect(guardadas).toEqual(new Set(['intro', 'orden']))
  sinConexion = false
  fireEvent.click(dentro.getByRole('button', { name: 'Reintentar' }))
  expect(apiFetch).toHaveBeenCalledWith(
    '/api/mis-capacitaciones/demo/examen',
    expect.objectContaining({ method: 'POST' }),
  )
  expect(await within(modal).findByText('Pregunta 1 de 2')).toBeTruthy()
  expect(dentro.getByRole('button', { name: 'Siguiente pregunta' })).toHaveProperty(
    'disabled',
    true,
  )
  fireEvent.click(dentro.getByRole('radio', { name: 'Casco' }))
  // Sin corrección inmediata: la nota se calcula al finalizar.
  expect(dentro.queryByRole('button', { name: 'Responder' })).toBeNull()
  expect(dentro.getByRole('progressbar')).toHaveProperty('value', 2)
  fireEvent.click(dentro.getByRole('button', { name: 'Siguiente pregunta' }))
  fireEvent.click(dentro.getByRole('radio', { name: 'Lentes' }))
  expect(dentro.getByRole('radio', { name: 'Lentes' }).closest('label')?.dataset.correcta).toBe(
    undefined,
  )
  await waitFor(() => expect(dentro.getByRole('progressbar')).toHaveProperty('value', 3))
  fireEvent.click(within(modal).getByRole('button', { name: 'Anterior' }))
  expect(await dentro.findByText('Aprobado · 3 de 3 puntos')).toBeTruthy()
  fireEvent.click(dentro.getByRole('button', { name: 'Siguiente' }))
  fireEvent.click(await dentro.findByRole('button', { name: 'Finalizar curso' }))
  expect(await dentro.findByText('¡Felicitaciones!')).toBeTruthy()
  // DEF-5011: el cierre muestra la nota con coma, como el resultado.
  expect(dentro.getByText('18,33 de 20')).toBeTruthy()
  expect(dentro.getByRole('link', { name: 'Ver certificado' }).getAttribute('href')).toBe(
    '/certificados/codigo-demo/documento',
  )
  expect(
    dentro.getByRole('link', { name: 'Volver a mis capacitaciones' }).getAttribute('href'),
  ).toBe('/trabajador/capacitaciones')
  expect(dentro.getByRole('button', { name: 'Volver al curso' })).toBeTruthy()
  const envios = vi.mocked(apiFetch).mock.calls
  const cierre = envios.find(([ruta]) => ruta.endsWith('/finalizar'))
  expect(JSON.parse(String(cierre?.[1]?.body))).toMatchObject({
    version: '1:1',
    secciones: ['intro', 'orden'],
    respuestas: { libre: ['x'], segunda: ['lentes'] },
  })
  const eventos = envios
    .filter(([ruta]) => ruta.endsWith('/avance') || ruta.endsWith('/finalizar'))
    .flatMap(([, opciones]) => JSON.parse(String(opciones?.body)).eventos)
  expect(eventos).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ tipo: 'PANTALLA_VISTA', capsulaId: 'intro' }),
      expect.objectContaining({ tipo: 'RESPUESTA_PREGUNTA', preguntaId: 'libre', ids: ['x'] }),
      expect.objectContaining({
        tipo: 'RESPUESTA_PREGUNTA',
        preguntaId: 'segunda',
        ids: ['lentes'],
      }),
    ]),
  )
  expect(
    new Set(eventos.filter(({ preguntaId }) => preguntaId === 'libre').map(({ clave }) => clave))
      .size,
  ).toBe(1)
  // HU-55: desde el cierre se pide ver el detalle de la nota y se cierra el reproductor.
  fireEvent.click(dentro.getByRole('button', { name: 'Ver el detalle de mi nota' }))
  expect(verResultado).toHaveBeenCalledOnce()
  expect(cerrar).toHaveBeenCalledOnce()
})

test('un intento nuevo no carga las respuestas ni los juegos de la evaluación anterior', async () => {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue({
    id: 'qa',
    email: null,
    username: 'qa',
    role: 'TRABAJADOR',
    tenantId: 'empresa',
    companySubdomain: null,
    debeCambiarPassword: false,
  })
  const anterior = 'apollo:curso:qa:curso:1:1'
  localStorage.setItem(anterior, JSON.stringify({ completadas: ['juego'], respuestas: {} }))
  let reiniciado = false
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.endsWith('/reintentar')) {
      reiniciado = true
      return Response.json({ disponible: true })
    }
    if (path.endsWith('/capsulas'))
      return Response.json({
        titulo: 'Curso de prueba',
        versionRecorrido: '1:1',
        ...(reiniciado
          ? { intento: '2026-12-11T18:00:00.000Z' }
          : { juegosCompletados: ['juego'], puedeReintentar: true }),
        capsulas: [{ id: 'juego', titulo: 'Ordenar', tipo: 'JUEGO' }],
      })
    if (path.endsWith('/juego'))
      return Response.json({
        revisionId: 'revision',
        payload: {
          templateId: 'drag_drop_blocks',
          version: '1.0',
          config: { pointsPerHit: 1, passingScore: 3, requireCompletion: true },
          data: {
            steps: [
              { id: 'x', texto: 'Uno' },
              { id: 'y', texto: 'Dos' },
              { id: 'z', texto: 'Tres' },
            ],
          },
        },
      })
    throw new Error(path)
  })
  render(<CapsulasCapacitacionModal capacitacion={{ id: 'curso' }} onCerrar={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Empezar un nuevo intento' }))
  expect(await screen.findByRole('button', { name: 'Verificar orden' })).toBeTruthy()
  expect(screen.getByRole('progressbar')).toHaveProperty('value', 0)
  expect(screen.getByRole('button', { name: 'Finalizar curso' })).toHaveProperty('disabled', true)
  expect(localStorage.getItem(anterior)).toContain('juego')
})

test('HU-54: mientras corre la espera entre intentos avisa desde cuándo y no deja empezar otro', async () => {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue({
    id: 'qa',
    email: null,
    username: 'qa',
    role: 'TRABAJADOR',
    tenantId: 'empresa',
    companySubdomain: null,
    debeCambiarPassword: false,
  })
  // 02:30 UTC son las 9:30 p. m. del día anterior en Lima.
  const desde = '2099-01-15T02:30:00.000Z'
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.endsWith('/capsulas'))
      return Response.json({
        titulo: 'Curso de prueba',
        versionRecorrido: '1:1',
        puedeReintentar: true,
        reintentarDesde: desde,
        capsulas: [{ id: 'juego', titulo: 'Ordenar', tipo: 'JUEGO' }],
      })
    throw new Error(path)
  })
  render(<CapsulasCapacitacionModal capacitacion={{ id: 'curso' }} onCerrar={vi.fn()} />)
  const aviso = await screen.findByText(/Podrás empezar un nuevo intento desde el/)
  expect(aviso.textContent).toMatch(/14\/0?1\/.*\b0?9:30\sp\.\sm\. \(hora de Perú\)$/)
  expect(screen.queryByRole('button', { name: 'Empezar un nuevo intento' })).toBeNull()
})

test('HU-47: en otro dispositivo retoma desde el punto del servidor y guarda cada 10 s y al salir', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    vi.mocked(obtenerUsuarioSesion).mockReturnValue({
      id: 'qa',
      email: null,
      username: 'qa',
      role: 'TRABAJADOR',
      tenantId: 'empresa',
      companySubdomain: null,
      debeCambiarPassword: false,
    })
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.endsWith('/capsulas'))
        return Response.json({
          id: 'curso',
          titulo: 'Curso multidispositivo',
          versionRecorrido: '2:1',
          opcionesReproductor: { permitirRetroceder: true, permitirRepetirJuegos: false },
          // Lo guardó otro dispositivo: este navegador no tiene copia local.
          puntoGuardado: {
            version: '2:1',
            seccionId: 'b',
            completadas: ['a'],
            respuestas: {},
            posiciones: { b: { diapositiva: 3 } },
          },
          capsulas: [
            { id: 'a', titulo: 'Primera', tipo: 'DIAPOSITIVAS', pantalla: true },
            { id: 'b', titulo: 'Segunda', tipo: 'DIAPOSITIVAS', pantalla: true },
            { id: 'c', titulo: 'Tercera', tipo: 'DIAPOSITIVAS', pantalla: true },
          ],
        })
      if (path.endsWith('/pantalla'))
        return Response.json({ titulo: 'Pantalla', contenido: { texto: path }, preguntas: [] })
      if (path.endsWith('/avance')) return Response.json({ guardado: true })
      throw new Error(path)
    })
    const curso = { id: 'curso' }
    const cerrar = vi.fn()
    const { rerender } = render(
      <CapsulasCapacitacionModal capacitacion={curso} onCerrar={cerrar} />,
    )
    expect(await screen.findByRole('heading', { name: 'Segunda' })).toBeTruthy()
    const guardados = () =>
      vi
        .mocked(apiFetch)
        .mock.calls.filter(([path]) => path === '/api/mis-capacitaciones/curso/avance')
    expect(guardados()).toHaveLength(0)
    // El respaldo local se escribe en cuanto el avance queda pendiente de enviar.
    await waitFor(() =>
      expect(localStorage.getItem('apollo:curso:qa:curso:2:1')).toContain(
        '"completadas":["a","b"]',
      ),
    )

    vi.advanceTimersByTime(10_000)
    await waitFor(() => expect(guardados()).toHaveLength(1))
    const [, envio] = guardados()[0]
    expect(envio).toMatchObject({ method: 'PUT', keepalive: false })
    expect(JSON.parse(String(envio!.body))).toMatchObject({
      version: '2:1',
      seccionId: 'b',
      posiciones: { b: { diapositiva: 3 } },
    })
    expect(JSON.parse(String(envio!.body)).completadas).toEqual(expect.arrayContaining(['a', 'b']))

    // Sin cambios no se vuelve a enviar.
    vi.advanceTimersByTime(10_000)
    await Promise.resolve()
    expect(guardados()).toHaveLength(1)

    // Al salir de la capacitación se guarda en el acto, aunque el navegador cierre la página.
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByRole('heading', { name: 'Tercera' })).toBeTruthy()
    rerender(<CapsulasCapacitacionModal capacitacion={null} onCerrar={cerrar} />)
    await waitFor(() => expect(guardados()).toHaveLength(3))
    expect(guardados()[2][1]).toMatchObject({ keepalive: true })
    expect(JSON.parse(String(guardados()[2][1]!.body))).toMatchObject({ seccionId: 'c' })
  } finally {
    vi.useRealTimers()
  }
})

test('HU-47: si el servidor rechaza el avance deja de guardar y lo avisa', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    vi.mocked(obtenerUsuarioSesion).mockReturnValue({
      id: 'qa',
      email: null,
      username: 'qa',
      role: 'TRABAJADOR',
      tenantId: 'empresa',
      companySubdomain: null,
      debeCambiarPassword: false,
    })
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.endsWith('/capsulas'))
        return Response.json({
          id: 'curso',
          titulo: 'Curso republicado',
          versionRecorrido: '1:1',
          opcionesReproductor: { permitirRetroceder: true, permitirRepetirJuegos: false },
          capsulas: [{ id: 'a', titulo: 'Primera', tipo: 'DIAPOSITIVAS', pantalla: true }],
        })
      if (path.endsWith('/pantalla'))
        return Response.json({ titulo: 'Pantalla', contenido: { texto: 'Hola' }, preguntas: [] })
      if (path.endsWith('/avance'))
        return Response.json(
          { message: 'El recorrido cambió. Abre nuevamente la capacitación.' },
          { status: 409 },
        )
      throw new Error(path)
    })
    render(<CapsulasCapacitacionModal capacitacion={{ id: 'curso' }} onCerrar={vi.fn()} />)
    await waitFor(() =>
      expect(localStorage.getItem('apollo:curso:qa:curso:1:1')).toContain('"completadas":["a"]'),
    )
    const guardados = () =>
      vi.mocked(apiFetch).mock.calls.filter(([path]) => path.endsWith('/avance'))
    vi.advanceTimersByTime(10_000)
    expect(
      await screen.findByText(
        'Tu avance ya no se está guardando. El recorrido cambió. Abre nuevamente la capacitación.',
      ),
    ).toBeTruthy()
    const cuerpo = JSON.parse(String(guardados()[0][1]!.body))
    expect(cuerpo).toMatchObject({ secuencia: 1, origen: expect.any(String) })
    // No insiste: el rechazo no se arregla reintentando.
    vi.advanceTimersByTime(30_000)
    await Promise.resolve()
    expect(guardados()).toHaveLength(1)
  } finally {
    vi.useRealTimers()
  }
})

test.each([
  [null, 'Verificar identidad'],
  [{ estado: 'PENDIENTE' }, 'Ver estado de identidad (en revisión)'],
  [{ estado: 'PENDIENTE', requiereNuevoEnvio: true }, 'Verificar identidad'],
])(
  'HU-62 CA1: informa el certificado retenido y adapta el enlace al envío %j',
  async (envio, etiqueta) => {
    vi.mocked(apiFetch).mockImplementation(async (path) => {
      if (path.endsWith('/capsulas'))
        return Response.json({
          id: 'demo',
          titulo: 'Curso seguridad',
          versionRecorrido: '1:1',
          capsulas: [{ id: 'intro', titulo: 'Introducción', tipo: 'DIAPOSITIVAS', pantalla: true }],
        })
      if (path.endsWith('/intro/pantalla'))
        return Response.json({
          titulo: 'Introducción',
          contenido: { texto: 'Contenido breve.' },
          preguntas: [],
        })
      if (path.endsWith('/avance')) return Response.json({ guardado: true })
      if (path.endsWith('/finalizar'))
        return Response.json({
          nota: 18,
          aprobada: true,
          codigo: null,
          certificadoRetenido: true,
        })
      if (path.endsWith('/perfil/consentimiento-biometrico')) return Response.json({ envio })
      throw new Error(path)
    })
    render(<CapsulasCapacitacionModal capacitacion={{ id: 'demo' }} onCerrar={vi.fn()} />)
    const modal = await screen.findByRole('dialog', { name: 'Curso seguridad' })
    const dentro = within(modal)
    expect(await dentro.findByText('Contenido breve.')).toBeTruthy()
    await waitFor(() => expect(dentro.getByRole('progressbar')).toHaveProperty('value', 1))
    fireEvent.click(dentro.getByRole('button', { name: 'Finalizar curso' }))
    expect(await dentro.findByText('¡Felicitaciones!')).toBeTruthy()
    const rutas = vi.mocked(apiFetch).mock.calls.map(([ruta]) => ruta)
    expect(rutas.filter((ruta) => /\/(avance|finalizar)$/.test(ruta))).toEqual([
      '/api/mis-capacitaciones/demo/avance',
      '/api/mis-capacitaciones/demo/finalizar',
    ])
    expect(
      dentro.getByText(
        'Aprobaste la capacitación. Tu certificado queda retenido hasta que se verifique tu identidad.',
      ),
    ).toBeTruthy()
    expect((await dentro.findByRole('link', { name: etiqueta })).getAttribute('href')).toBe(
      '/perfil#seguridad',
    )
    expect(dentro.queryByRole('link', { name: 'Ver certificado' })).toBeNull()
  },
)

test('HU-47 (DEF-166): el minijuego a medio responder se retoma al reabrir en otro dispositivo', async () => {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue({
    id: 'qa',
    email: null,
    username: 'qa',
    role: 'TRABAJADOR',
    tenantId: 'empresa',
    companySubdomain: null,
    debeCambiarPassword: false,
  })
  const REV = '00000000-0000-4000-8000-0000000000aa'
  const juegoPayload = {
    templateId: 'true_false',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      segundos: 30,
      opciones: [
        { id: 'v', texto: 'Verdadero' },
        { id: 'f', texto: 'Falso' },
      ],
      items: [
        { id: 'p1', texto: 'Primera', opcionesIds: ['v', 'f'] },
        { id: 'p2', texto: 'Segunda', opcionesIds: ['v', 'f'] },
      ],
    },
  }
  let puntoGuardado: unknown
  vi.mocked(apiFetch).mockImplementation(async (path, init) => {
    if (path.endsWith('/capsulas'))
      return Response.json({
        id: 'curso',
        titulo: 'Curso',
        versionRecorrido: '1:1',
        opcionesReproductor: { permitirRetroceder: true, permitirRepetirJuegos: false },
        ...(puntoGuardado ? { puntoGuardado } : {}),
        capsulas: [{ id: 'juego', titulo: 'Decisiones', tipo: 'JUEGO' }],
      })
    if (path.endsWith('/juego')) return Response.json({ revisionId: REV, payload: juegoPayload })
    if (path.endsWith('/avance')) {
      const { eventos, ...punto } = JSON.parse(String(init?.body))
      void eventos
      puntoGuardado = punto
      return Response.json({ guardado: true, guardadoEn: new Date().toISOString() })
    }
    throw new Error(String(path))
  })
  const curso = { id: 'curso' }
  const cerrar = vi.fn()
  const { rerender } = render(<CapsulasCapacitacionModal capacitacion={curso} onCerrar={cerrar} />)

  // Responde la primera pregunta: avanza a la segunda.
  fireEvent.click(await screen.findByText('Verdadero'))
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar respuesta' }))
  await waitFor(() => expect(screen.getByText('Pregunta 2 de 2')).toBeTruthy())

  // Cierra el reproductor: el borrador llega al servidor.
  rerender(<CapsulasCapacitacionModal capacitacion={null} onCerrar={cerrar} />)
  await waitFor(() => expect(puntoGuardado).toBeTruthy())

  // Otro dispositivo no tiene copia local: solo cuenta el punto del servidor (CA2).
  localStorage.clear()

  // Reabre: retoma en la pregunta 2, no vuelve a la pregunta 1.
  rerender(<CapsulasCapacitacionModal capacitacion={curso} onCerrar={cerrar} />)
  await waitFor(() => expect(screen.getByText('Pregunta 2 de 2')).toBeTruthy())
})

/** Recorrido de pantallas sin preguntas: cada una se completa sola al abrirse. */
function abrirPantallas(ids: string[], alGuardar: () => Response | Promise<Response>) {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue({
    id: 'qa',
    email: null,
    username: 'qa',
    role: 'TRABAJADOR',
    tenantId: 'empresa',
    companySubdomain: null,
    debeCambiarPassword: false,
  })
  vi.mocked(apiFetch).mockImplementation(async (path) => {
    if (path.endsWith('/capsulas'))
      return Response.json({
        id: 'curso',
        titulo: 'Curso',
        versionRecorrido: '1:1',
        capsulas: ids.map((id) => ({ id, titulo: id, tipo: 'DIAPOSITIVAS', pantalla: true })),
      })
    if (path.endsWith('/pantalla'))
      return Response.json({ titulo: 'x', contenido: { texto: 'Hola' }, preguntas: [] })
    if (path.endsWith('/avance')) return alGuardar()
    if (path.endsWith('/finalizar'))
      return Response.json({ nota: 20, aprobada: true, codigo: null })
    throw new Error(path)
  })
  return render(<CapsulasCapacitacionModal capacitacion={{ id: 'curso' }} onCerrar={vi.fn()} />)
}

/** Pulsa el botón en la misma actualización del DOM que lo habilita, antes de los efectos. */
function pulsarAlHabilitarse(nombre: string) {
  const observador = new MutationObserver(() => {
    const boton = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes(nombre),
    )
    if (!boton || boton.disabled) return
    observador.disconnect()
    boton.click()
  })
  observador.observe(document.body, { subtree: true, childList: true, attributes: true })
}

const guardado = () => Response.json({ guardado: true })

test('HU-47: «Siguiente» avanza aunque se pulse justo al completarse la sección', async () => {
  pulsarAlHabilitarse('Siguiente')
  abrirPantallas(['Primera', 'Segunda'], guardado)
  expect(await screen.findByText('Paso 2 de 2')).toBeTruthy()
  expect(screen.queryByText(/No se pudo confirmar el avance/)).toBeNull()
})

test('HU-47: «Finalizar curso» termina aunque se pulse justo al completarse la sección', async () => {
  pulsarAlHabilitarse('Finalizar curso')
  abrirPantallas(['Única'], guardado)
  await waitFor(() =>
    expect(vi.mocked(apiFetch).mock.calls.some(([path]) => path.endsWith('/finalizar'))).toBe(true),
  )
  expect(screen.queryByText(/No se pudo guardar la última cápsula/)).toBeNull()
})

test.each([
  ['el servidor falla', () => Response.json({}, { status: 500 })],
  ['el servidor lo rechaza', () => Response.json({}, { status: 409 })],
  ['no hay conexión', () => Promise.reject(new TypeError('Failed to fetch'))],
])('HU-47: «Siguiente» no avanza si %s', async (_, alGuardar) => {
  abrirPantallas(['Primera', 'Segunda'], alGuardar)
  await waitFor(() => expect(screen.getByRole('progressbar')).toHaveProperty('value', 1))
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
  expect(await screen.findByText(/No se pudo confirmar el avance/)).toBeTruthy()
  expect(screen.getByText('Paso 1 de 2')).toBeTruthy()
})
