import { describe, expect, it } from 'vitest'
import {
  destinoBusqueda,
  excedeSinGuardar,
  fraccionVista,
  MAXIMO_SIN_GUARDAR_SEG,
  maximoTrasLectura,
  posicionInicial,
} from './bloqueoAdelanto'

const f = { inicioSeg: 10, finSeg: 610 }

describe('HU-45 CA1: búsquedas en el video', () => {
  it('no deja adelantar más allá de lo visto', () => {
    expect(destinoBusqueda(400, 120, f)).toBe(120)
    expect(destinoBusqueda(610, 120, f)).toBe(120)
  })

  it('deja retroceder y moverse dentro de lo visto', () => {
    expect(destinoBusqueda(50, 120, f)).toBeNull()
    expect(destinoBusqueda(120.3, 120, f)).toBeNull()
  })

  it('no deja salir antes del inicio del fragmento', () => {
    expect(destinoBusqueda(2, 120, f)).toBe(10)
  })

  it('una posición inválida vuelve al máximo', () => {
    expect(destinoBusqueda(Number.NaN, 120, f)).toBe(120)
  })

  it('con el video completo se puede ir a cualquier parte', () => {
    expect(destinoBusqueda(600, 610, f)).toBeNull()
  })
})

describe('HU-45 CA1: máximo visto', () => {
  it('crece con la reproducción natural', () => {
    expect(maximoTrasLectura({ t: 100, reloj: 0 }, { t: 100.25, reloj: 250 }, 100, f)).toBe(100.25)
  })

  it('crece aunque el navegador espacie las lecturas (pestaña en segundo plano)', () => {
    expect(maximoTrasLectura({ t: 100, reloj: 0 }, { t: 103, reloj: 3000 }, 100, f)).toBe(103)
  })

  it('un salto instantáneo no cuenta como visto', () => {
    expect(maximoTrasLectura({ t: 100, reloj: 0 }, { t: 400, reloj: 50 }, 100, f)).toBe(100)
  })

  it('ver de nuevo lo ya visto no cambia el máximo', () => {
    expect(maximoTrasLectura({ t: 40, reloj: 0 }, { t: 40.25, reloj: 250 }, 100, f)).toBe(100)
  })

  it('no avanza desde una posición que no había visto', () => {
    expect(maximoTrasLectura({ t: 300, reloj: 0 }, { t: 300.25, reloj: 250 }, 100, f)).toBe(100)
  })

  it('no pasa del final del fragmento', () => {
    expect(maximoTrasLectura({ t: 609.9, reloj: 0 }, { t: 610.2, reloj: 300 }, 609.9, f)).toBe(610)
  })
})

describe('HU-45: retomar y barra de avance', () => {
  it('retoma donde se quedó y empieza de nuevo si ya terminó', () => {
    expect(posicionInicial(250, false, f)).toBe(250)
    expect(posicionInicial(610, true, f)).toBe(10)
    expect(posicionInicial(3, false, f)).toBe(10)
  })

  it('calcula la fracción vista del fragmento', () => {
    expect(fraccionVista(10, f)).toBe(0)
    expect(fraccionVista(310, f)).toBe(0.5)
    expect(fraccionVista(610, f)).toBe(1)
  })
})

describe('HU-45: avance sin guardar (sin conexión)', () => {
  it('deja seguir mientras lo no guardado entra en un solo reporte', () => {
    expect(excedeSinGuardar(130, 120)).toBe(false)
    expect(excedeSinGuardar(120 + MAXIMO_SIN_GUARDAR_SEG, 120)).toBe(false)
  })

  it('pide pausar cuando lo no guardado ya no entraría en un reporte', () => {
    expect(excedeSinGuardar(120 + MAXIMO_SIN_GUARDAR_SEG + 0.1, 120)).toBe(true)
  })

  it('el límite queda por debajo de lo que el servidor reconoce de una vez', () => {
    // Servidor: min(transcurrido, 30) × 1,1 + 2. Sin conexión, el reloj real avanza
    // al menos lo mismo que el video, así que el reporte al reconectar se acepta.
    const permitido = (seg: number) => Math.min(seg, 30) * 1.1 + 2
    const peorCaso = MAXIMO_SIN_GUARDAR_SEG + 0.3 // un timeupdate de margen
    expect(peorCaso).toBeLessThan(permitido(peorCaso))
  })
})
