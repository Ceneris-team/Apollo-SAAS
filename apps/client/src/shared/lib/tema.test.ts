import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as compartido from '@apollo/shared/src/utils/tema.util'
import * as api from '../../../../api/src/empresas/tema'

const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8')

/** Colores de los dos extremos de un `linear-gradient(...)` del énfasis. */
const paradas = (degradado: string) => degradado.match(/#[0-9a-f]{6}/g) ?? []

describe('HT-08: tema por empresa', () => {
  it('DEF-34: el tema por defecto del formulario es el mismo que el de index.css', () => {
    const porDefecto = (variable: string) =>
      css.match(new RegExp(`var\\(${variable}, (#[0-9a-f]{6})\\)`))?.[1]
    expect(porDefecto('--marca-primary')).toBe(compartido.TEMA_APOLLO.colorPrimario)
    expect(porDefecto('--marca-accent-strong')).toBe(compartido.TEMA_APOLLO.colorAcento)
    expect(css).toContain(`--background: ${compartido.FONDO_LIENZO};`)
  })

  it('DEF-62: sin tema de empresa el énfasis es el marino de Apollo', () => {
    // El tema por defecto no escribe nada: el valor sale del respaldo de index.css.
    expect(compartido.variablesTema(null)).toEqual({})
    expect(compartido.variablesTema({ colorPrimario: null, colorAcento: null })).toEqual({})
    expect(css).toContain('--apollo-fill: linear-gradient(155deg, #17325f 0%, #0b1b3a 62%);')
    expect(css).toContain('--strong-fill: var(--marca-strong-fill, var(--apollo-fill));')
    // El logo del producto no sigue a la empresa: usa el marino fijo, no --strong-fill.
    expect(css).toMatch(/\.apollo-marca \{\s*background: var\(--apollo-fill\);/)
    // Los tonos de referencia del énfasis son los mismos que los respaldos de index.css.
    const { claro, oscuro } = compartido.APOLLO_FUERTE
    for (const [token, valor] of Object.entries(claro)) {
      if (token.startsWith('--'))
        expect(css).toContain(`${token}: var(--marca${token.slice(1)}, ${valor})`)
    }
    for (const [token, valor] of Object.entries(oscuro)) {
      if (token.startsWith('--')) {
        expect(css).toContain(`${token}: var(--marca${token.slice(1)}-dark, ${valor})`)
      }
    }
    expect(css).toContain(
      `--apollo-fill: linear-gradient(155deg, ${claro.desde} 0%, ${claro.hasta} 62%);`,
    )
    expect(css).toContain(
      `--apollo-fill: linear-gradient(155deg, ${oscuro.desde} 0%, ${oscuro.hasta} 62%);`,
    )
  })

  it('DEF-62: con tema, el énfasis se deriva del primario y no queda en azul marino', () => {
    const vars = compartido.variablesTema({ colorPrimario: '#14532d', colorAcento: '#0f766e' })
    for (const token of ['--strong', '--strong-hover', '--strong-muted', '--highlight']) {
      expect(vars[token]).toMatch(/^#[0-9a-f]{6}$/)
      expect(vars[`${token}-dark`]).toMatch(/^#[0-9a-f]{6}$/)
    }
    for (const token of ['--strong-fill', '--strong-fill-dark']) {
      // Mantiene el degradado del rediseño, pero con el color de la empresa.
      expect(vars[token]).toMatch(/^linear-gradient\(155deg, #[0-9a-f]{6} 0%, #[0-9a-f]{6} 62%\)$/)
      expect(vars[token]).not.toContain('#17325f')
      expect(vars[token]).not.toContain('#0b1b3a')
      expect(vars[token]).not.toContain('#2a4b85')
      expect(vars[token]).not.toContain('#1a3363')
      // Verde, no azul: el canal verde manda sobre el azul en los dos extremos.
      for (const parada of paradas(vars[token])) {
        const [, g, b] = [1, 3, 5].map((i) => parseInt(parada.slice(i, i + 2), 16))
        expect(g).toBeGreaterThan(b)
      }
    }
    // Y cada variable de index.css la toma del tema, sin color fijo propio.
    for (const token of ['--strong', '--strong-hover', '--strong-muted', '--highlight']) {
      expect(css).toContain(`${token}: var(--marca${token.slice(1)},`)
      expect(css).toContain(`${token}: var(--marca${token.slice(1)}-dark,`)
    }
  })

  it.each(['#1a5fd0', '#14532d', '#7a1f5c', '#9a3412', '#767676', '#000000', '#c2410c'])(
    'DEF-62 · %s: el texto de la tarjeta destacada contrasta sobre la superficie',
    (primario) => {
      for (const modo of ['claro', 'oscuro'] as const) {
        const vars = compartido.superficieFuerte(primario, modo)
        for (const fondo of [...paradas(vars['--strong-fill']), vars['--strong']]) {
          // Texto blanco (--strong-foreground) y el secundario (--strong-muted).
          expect(compartido.contraste('#ffffff', fondo)).toBeGreaterThanOrEqual(4.5)
          expect(compartido.contraste(vars['--strong-muted'], fondo)).toBeGreaterThanOrEqual(4.5)
          // La barra de avance y los realces deben verse como gráfico (3:1).
          expect(compartido.contraste(vars['--highlight'], fondo)).toBeGreaterThanOrEqual(3)
        }
      }
    },
  )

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
