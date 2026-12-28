// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CapsulasDto, MaterialParaCapsulaDto } from '@apollo/shared/src/dtos/capsula.dto'
import { afterEach, expect, test, vi } from 'vitest'
import { capsulasApi, ErrorApi } from './capsulas'
import { CapsulaModal } from './CapsulaModal'

vi.mock('./capsulas', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./capsulas')>()),
  capsulasApi: vi.fn(),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function material(extension: string, paginas: number | null): MaterialParaCapsulaDto {
  return {
    id: `m-${extension}-${paginas}`,
    nombre: `Material.${extension}`,
    extension,
    metadatos: paginas === null ? null : { paginas },
    transcripcionDisponible: false,
  }
}

function datos(materiales: MaterialParaCapsulaDto[]): CapsulasDto {
  return {
    capacitacion: { id: 'c1', titulo: 'Seguridad', estado: 'BORRADOR', editable: true },
    version: 1,
    maxCapsulas: 20,
    capsulas: [],
    materiales,
  }
}

/** Abre el modal en «Grupo de diapositivas» y elige el material indicado. */
function abrirConMaterial(m: MaterialParaCapsulaDto) {
  render(
    <CapsulaModal
      cursoId="c1"
      datos={datos([m])}
      capsula={null}
      onCerrar={() => {}}
      onGuardado={() => {}}
      onConflicto={() => {}}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: /Un grupo de páginas de un PDF/ }))
  fireEvent.change(screen.getByLabelText('Material'), { target: { value: m.id } })
}

test('DEF-110: el conteo de páginas del archivo concuerda en singular y en plural', () => {
  abrirConMaterial(material('pdf', 1))
  // El bug: decía «El archivo tiene 1 páginas».
  expect(screen.getByText('El archivo tiene 1 página')).toBeTruthy()
  cleanup()

  abrirConMaterial(material('pdf', 2))
  expect(screen.getByText('El archivo tiene 2 páginas')).toBeTruthy()
  cleanup()

  abrirConMaterial(material('pdf', 101))
  expect(screen.getByText('El archivo tiene 101 páginas')).toBeTruthy()
})

test('DEF-110: una presentación cuenta diapositivas, también en singular', () => {
  abrirConMaterial(material('pptx', 1))
  expect(screen.getByText('El archivo tiene 1 diapositiva')).toBeTruthy()
  cleanup()

  abrirConMaterial(material('pptx', 24))
  expect(screen.getByText('El archivo tiene 24 diapositivas')).toBeTruthy()
})

test('DEF-110: sin conteo (0 o desconocido) no se inventa un número', () => {
  // Un PPT recién subido todavía no sabe cuántas diapositivas tiene.
  abrirConMaterial(material('pptx', null))
  expect(screen.queryByText(/El archivo tiene/)).toBeNull()
  expect(screen.getByText(/Aún no se conoce cuántas diapositivas/)).toBeTruthy()
  cleanup()

  // 0 páginas no es un conteo válido: se trata igual que desconocido.
  abrirConMaterial(material('pdf', 0))
  expect(screen.queryByText(/El archivo tiene/)).toBeNull()
})

test('DEF-194: una cápsula generada no ofrece desanclar su pregunta', () => {
  const m: MaterialParaCapsulaDto = {
    id: 'm-video',
    nombre: 'Video.mp4',
    extension: 'mp4',
    metadatos: { duracionSegundos: 600 },
    transcripcionDisponible: true,
  }
  const capsula: import('@apollo/shared/src/dtos/capsula.dto').CapsulaDto = {
    id: 'capsula-generada',
    tipo: 'VIDEO',
    generadaPorIa: true,
    titulo: 'Primera cápsula',
    descripcion: 'Resumen',
    orden: 1,
    contenido: { inicioSeg: 0, finSeg: 180 },
    material: { id: 'm-video', nombre: 'Video.mp4', extension: 'mp4' },
    actualizadoEn: '2026-12-23T12:00:00.000Z',
  }
  render(
    <CapsulaModal
      cursoId="c1"
      datos={{ ...datos([m]), capsulas: [capsula] }}
      capsula={capsula}
      onCerrar={() => {}}
      onGuardado={() => {}}
      onConflicto={() => {}}
    />,
  )
  expect(screen.queryByText(/Desanclar y guardar/i)).toBeNull()
  expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeTruthy()
})

test('DEF-221: explica qué pregunta de la cápsula vecina impide mover el corte', async () => {
  const m: MaterialParaCapsulaDto = {
    id: 'm-video',
    nombre: 'Video.mp4',
    extension: 'mp4',
    metadatos: { duracionSegundos: 600 },
    transcripcionDisponible: true,
  }
  const capsula: import('@apollo/shared/src/dtos/capsula.dto').CapsulaDto = {
    id: 'capsula-generada',
    tipo: 'VIDEO',
    generadaPorIa: true,
    titulo: 'Segunda cápsula',
    descripcion: 'Resumen',
    orden: 2,
    contenido: { inicioSeg: 240, finSeg: 540 },
    material: { id: 'm-video', nombre: 'Video.mp4', extension: 'mp4' },
    actualizadoEn: '2026-12-23T12:00:00.000Z',
  }
  vi.mocked(capsulasApi).mockRejectedValueOnce(
    new ErrorApi(
      'Una pregunta quedaría fuera de la cápsula «Primera cápsula».',
      409,
      'PREGUNTAS_ANCLADAS',
      {
        capsulaId: 'capsula-vecina',
        capsulaTitulo: 'Primera cápsula',
        preguntas: [{ id: 'pregunta', enunciado: '¿Qué EPP corresponde?', segundo: 260 }],
      },
    ),
  )
  render(
    <CapsulaModal
      cursoId="c1"
      datos={{ ...datos([m]), capsulas: [capsula] }}
      capsula={capsula}
      onCerrar={() => {}}
      onGuardado={() => {}}
      onConflicto={() => {}}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect(
    await screen.findByText(
      'No se guardó porque la pregunta «¿Qué EPP corresponde?» de la cápsula «Primera cápsula» quedaría fuera de su fragmento. Ajusta el corte para conservarla.',
    ),
  ).toBeTruthy()
})
