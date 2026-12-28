// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { srcSetImagenBanco } from './imagenBanco'

test('HT-21: crea srcset móvil y PC para imágenes del banco', () => {
  expect(srcSetImagenBanco('/api/imagenes-banco/11111111-1111-4111-8111-111111111111')).toBe(
    '/api/imagenes-banco/11111111-1111-4111-8111-111111111111?tamano=movil 480w, /api/imagenes-banco/11111111-1111-4111-8111-111111111111 960w',
  )
})

test('HT-21: no cambia URLs externas ni rutas ajenas al banco', () => {
  expect(srcSetImagenBanco('https://cdn.example.test/foto.webp')).toBeUndefined()
  expect(srcSetImagenBanco('/favicon.svg')).toBeUndefined()
})
