import { describe, expect, it } from 'vitest'
import {
  calcularRecorteAjustado,
  calcularRecorteAutomatico,
  estiloImagenEnMarco,
  tieneOtrasProporciones,
} from './recorteImagen'

describe('HU-31 · geometría de recorte automático y ajuste manual 4:3', () => {
  it('mantiene sin recorte una imagen que ya tiene proporción 4:3', () => {
    expect(tieneOtrasProporciones(1200, 900)).toBe(false)
    expect(calcularRecorteAutomatico(1200, 900)).toEqual({
      x: 0,
      y: 0,
      ancho: 1,
      alto: 1,
    })
  })

  it('recorta horizontalmente al centro una imagen panorámica (1600×600 -> 800×600)', () => {
    expect(tieneOtrasProporciones(1600, 600)).toBe(true)
    expect(calcularRecorteAutomatico(1600, 600)).toEqual({
      x: 0.25,
      y: 0,
      ancho: 0.5,
      alto: 1,
    })
  })

  it('recorta verticalmente al centro una imagen vertical (600×900 -> 600×450)', () => {
    expect(tieneOtrasProporciones(600, 900)).toBe(true)
    expect(calcularRecorteAutomatico(600, 900)).toEqual({
      x: 0,
      y: 0.25,
      ancho: 1,
      alto: 0.5,
    })
  })

  it('permite ajustar posición y zoom respetando siempre los límites [0, 1]', () => {
    // Imagen panorámica 1600×600 movida completamente a la derecha sin zoom.
    expect(calcularRecorteAjustado(1600, 600, 1, 1, 0.5)).toEqual({
      x: 0.5,
      y: 0,
      ancho: 0.5,
      alto: 1,
    })

    // Imagen 4:3 con zoom 2x centrada.
    expect(calcularRecorteAjustado(1200, 900, 2, 0.5, 0.5)).toEqual({
      x: 0.25,
      y: 0.25,
      ancho: 0.5,
      alto: 0.5,
    })

    // Zoom 2x en esquina inferior derecha.
    const esquina = calcularRecorteAjustado(1200, 900, 2, 1, 1)
    expect(esquina).toEqual({ x: 0.5, y: 0.5, ancho: 0.5, alto: 0.5 })
    expect(esquina.x + esquina.ancho).toBeLessThanOrEqual(1)
    expect(esquina.y + esquina.alto).toBeLessThanOrEqual(1)
  })

  it('genera estilos CSS exactos para encuadrar la región recortada en el marco 4:3', () => {
    expect(estiloImagenEnMarco({ x: 0.25, y: 0, ancho: 0.5, alto: 1 })).toEqual({
      width: '200.0000%',
      height: '100.0000%',
      left: '-50.0000%',
      top: '0.0000%',
    })
  })
})
