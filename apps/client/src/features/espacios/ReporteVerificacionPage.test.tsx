// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { ReporteVerificacionPage } from './ReporteVerificacionPage'

afterEach(() => cleanup())

test('HT-22: verifica la emisión sin mostrar datos de trabajadores', () => {
  window.history.replaceState(
    null,
    '',
    '/reportes/verificacion?pagina=2&fecha=2026-12-23T10%3A00%3A00.000Z&empresa=Empresa%20Demo&sede=Lima&area=Operaciones',
  )
  render(<ReporteVerificacionPage />)

  expect(screen.getByRole('heading', { name: 'Reporte de formación verificado' })).toBeTruthy()
  expect(screen.getByText('Empresa Demo')).toBeTruthy()
  expect(screen.getByText('Sede Lima · Área Operaciones')).toBeTruthy()
  expect(screen.getByText('2')).toBeTruthy()
  expect(screen.getByText(/no contiene datos personales/i)).toBeTruthy()
})
