// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CapsulasDto, MaterialParaCapsulaDto } from '@apollo/shared/src/dtos/capsula.dto'
import { afterEach, expect, test } from 'vitest'
import { CapsulaModal } from './CapsulaModal'

afterEach(cleanup)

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
