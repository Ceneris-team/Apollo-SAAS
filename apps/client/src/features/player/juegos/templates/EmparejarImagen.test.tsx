// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { publicEvaluationContent, validarJuegoAutor } from '@apollo/schemas'
import { GameEngine } from '../components/GameEngine'

afterEach(cleanup)
test('HU-38 muestra imágenes y texto, permite completar las tres parejas', () => {
  const opciones = [
    { id: 'x', texto: 'Casco', imagenUrl: '/favicon.svg' },
    { id: 'y', texto: 'Guantes' },
    { id: 'z', texto: 'Gafas' },
  ]
  const draft = validarJuegoAutor({
    templateId: 'match_pairs',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      opciones,
      items: opciones.map((o, i) => ({
        id: `i${i}`,
        texto: `Señal ${i}`,
        imagenUrl: `/senal-${i}.png`,
        opcionesIds: opciones.map((x) => x.id),
        correctaId: o.id,
        explanation: 'Motivo de seguridad',
      })),
    },
  })
  const publico = publicEvaluationContent(draft)
  const completar = vi.fn()
  render(<GameEngine payload={publico} onComplete={completar} />)
  expect(document.querySelectorAll('img')).toHaveLength(4)
  const casco = screen.getByRole('button', { name: 'Casco' })
  expect(casco.querySelector('img')?.getAttribute('src')).toBe('/favicon.svg')
  opciones.forEach((o, i) => {
    fireEvent.click(screen.getByRole('button', { name: `Señal ${i}` }))
    fireEvent.click(screen.getByRole('button', { name: o.texto }))
  })
  fireEvent.click(screen.getByRole('button', { name: 'Comprobar parejas' }))
  expect(completar).toHaveBeenCalledWith(
    expect.arrayContaining([
      { itemId: 'i0', opcionId: 'x' },
      { itemId: 'i1', opcionId: 'y' },
      { itemId: 'i2', opcionId: 'z' },
    ]),
  )
})
