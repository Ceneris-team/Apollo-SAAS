import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as compartido from '@apollo/shared/src/utils/tema.util'
import * as api from '../../../../api/src/empresas/tema'

const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8')

describe('HT-08: tema por empresa', () => {
  it('DEF-34: el tema por defecto del formulario es el mismo que el de index.css', () => {
    const porDefecto = (variable: string) =>
      css.match(new RegExp(`var\\(${variable}, (#[0-9a-f]{6})\\)`))?.[1]
    expect(porDefecto('--marca-primary')).toBe(compartido.TEMA_APOLLO.colorPrimario)
    expect(porDefecto('--marca-accent-strong')).toBe(compartido.TEMA_APOLLO.colorAcento)
    expect(css).toContain(`--background: ${compartido.FONDO_LIENZO};`)
  })

  it('DEF-36: valida el acento contra el lienzo y el menú activo, no solo el blanco', () => {
    expect(compartido.contraste('#767676', '#ffffff')).toBeGreaterThan(4.5)
    expect(compartido.errorColorTema('colorAcento', '#767676')).toMatch(/4\.0:1/)
    expect(compartido.peorUso('colorAcento', '#c2410c').donde).toBe(
      'el menú activo y las etiquetas',
    )
    expect(compartido.errorColorTema('colorAcento', compartido.TEMA_APOLLO.colorAcento)).toBeNull()
    expect(
      compartido.errorColorTema('colorPrimario', compartido.TEMA_APOLLO.colorPrimario),
    ).toBeNull()
  })

  it.each([
    '#1a5fd0',
    '#767676',
    '#777777',
    '#c2410c',
    '#b23c0a',
    '#14532d',
    '#0f766e',
    '#7a1f5c',
    '#9d174d',
    '#000000',
    '#ffffff',
    '#f5d742',
    '#9ad0ff',
    '#2d2d2d',
    '#5b6cff',
  ])('%s: el formulario y la API deciden lo mismo', (color) => {
    for (const campo of ['colorPrimario', 'colorAcento'] as const) {
      expect(api.errorColorTema(campo, color)).toBe(compartido.errorColorTema(campo, color))
    }
    expect(api.fondoAcento(color)).toBe(compartido.fondoAcento(color))
    expect(api.hoverPrimario(color)).toBe(compartido.hoverPrimario(color))
  })
})
