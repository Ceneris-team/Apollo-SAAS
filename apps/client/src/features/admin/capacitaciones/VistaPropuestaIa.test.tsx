// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { iconosJuego } from '@apollo/schemas'
import { EtiquetaJuego } from '../../player/juegos/components/EtiquetaJuego'
import { VistaPropuestaIa } from './VistaPropuestaIa'

afterEach(cleanup)
test('todos los iconos del catálogo tienen un símbolo en el reproductor', () => {
  const { container } = render(
    <>
      {iconosJuego.map((icono) => (
        <EtiquetaJuego key={icono} icono={icono} texto={icono} />
      ))}
    </>,
  )
  expect(container.querySelectorAll('svg').length).toBe(iconosJuego.length)
})

test('permite probar el juego y solo calcula la aceptación de la propuesta tras revisar todo', () => {
  const json = JSON.stringify({
    ficha: {
      titulo: 'Revisión de seguridad',
      descripcion: 'Controles en obra',
      categoria: 'SST',
      duracionMinutos: 10,
      notaMinima: 11,
      intentos: 1,
    },
    capsulas: [
      {
        title: 'Revisión del equipo',
        summaryText: 'Comprueba el equipo antes de iniciar.',
        sourceReference: {},
        scenarios: [],
        questions: Array.from({ length: 4 }, (_, i) => ({
          id: 'q' + i,
          type: 'OPCION_UNICA',
          questionText: 'Control ' + i,
          options: [
            { id: 'a', text: 'Antes' },
            { id: 'b', text: 'Después' },
          ],
          correctOptionIds: ['a'],
          explanation: 'Antes de iniciar.',
        })),
      },
    ],
    juegos: [
      {
        titulo: 'Pasos de revisión',
        contenido: {
          templateId: 'drag_drop_blocks',
          version: '1.0',
          config: { pointsPerHit: 1, passingScore: 2, requireCompletion: true },
          data: {
            steps: ['Revisar', 'Comunicar', 'Corregir'].map((texto, i) => ({
              id: 'p' + i,
              texto,
              icono: 'eye',
              explanation: 'Paso ' + i,
            })),
          },
        },
      },
    ],
  })
  const { container } = render(<VistaPropuestaIa json={json} />)
  expect(container.querySelectorAll('svg.lucide-eye')).toHaveLength(3)
  fireEvent.click(screen.getByText('Probar como participante'))
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByText('Cerrar prueba'))
  for (const boton of screen.getAllByText('Aceptar').slice(0, 4)) fireEvent.click(boton)
  expect(screen.queryByText(/Alcanza el mínimo/)).toBeNull()
  fireEvent.click(screen.getAllByText('Rechazar')[4])
  expect(screen.getByText(/4 de 5 aceptadas.*80 %/)).toBeTruthy()
  fireEvent.click(screen.getAllByText('Rechazar')[0])
  expect(screen.getByText(/Requiere correcciones/)).toBeTruthy()
})
