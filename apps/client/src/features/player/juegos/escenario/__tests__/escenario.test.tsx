// @vitest-environment jsdom
import type { Escenario as EscenarioJuego } from '@apollo/schemas'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import {
  erroresPorRuta,
  nuevoNodo,
  ordenarPasos,
  quitarNodo,
} from '../../../../admin/capacitaciones/escenario/escenarios'
import { Escenario } from '../Escenario'

afterEach(cleanup)

const juego: EscenarioJuego = {
  tipo: 'escenario',
  nodoInicialId: 'p1',
  nodos: [
    {
      id: 'p2',
      situacion: 'Tu supervisor llega y te pide ayuda para limpiar.',
      opciones: [
        {
          id: 'a',
          texto: 'Uso el kit de derrames con EPP',
          consecuencia: 'El área queda limpia y segura.',
          siguienteNodoId: null,
        },
        {
          id: 'b',
          texto: 'Limpio con un trapo',
          consecuencia: 'Te quemas la mano.',
          siguienteNodoId: null,
        },
      ],
    },
    {
      id: 'p1',
      situacion: 'Ves un charco de ácido junto a un bidón.',
      opciones: [
        {
          id: 'a',
          texto: 'Aíslo la zona y aviso',
          consecuencia: 'Nadie pisa el charco.',
          siguienteNodoId: 'p2',
        },
        {
          id: 'b',
          texto: 'Sigo trabajando',
          consecuencia: 'Un compañero resbala.',
          siguienteNodoId: null,
        },
      ],
    },
  ],
}

describe('HU-27: reproductor del escenario', () => {
  it('muestra la consecuencia de la opción elegida y sigue al paso al que lleva', async () => {
    const user = userEvent.setup()
    render(<Escenario juego={juego} />)

    expect(screen.getByRole('heading', { name: /charco de ácido/ })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Aíslo la zona/ }))
    expect(screen.getByText('Nadie pisa el charco.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Sigo trabajando/ }).hasAttribute('disabled')).toBe(
      true,
    )

    await user.click(screen.getByRole('button', { name: /Continuar/ }))
    expect(screen.getByRole('heading', { name: /supervisor llega/ })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Limpio con un trapo/ }))
    await user.click(screen.getByRole('button', { name: /Ver resumen/ }))

    expect(screen.getByRole('heading', { name: 'Fin del escenario' })).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /Volver a empezar/ }))
    expect(screen.getByRole('heading', { name: /charco de ácido/ })).toBeTruthy()
  })
})

describe('HU-27: ayudas del editor de escenarios', () => {
  it('ordena los pasos desde el inicial', () => {
    expect(ordenarPasos(juego).nodos.map((n) => n.id)).toEqual(['p1', 'p2'])
  })

  it('al quitar un paso, las opciones que llevaban a él terminan el escenario', () => {
    const sin = quitarNodo(juego, 'p2')
    expect(sin.nodos.map((n) => n.id)).toEqual(['p1'])
    expect(sin.nodos[0].opciones[0].siguienteNodoId).toBeNull()
  })

  it('un paso nuevo trae dos opciones vacías y un id libre, y marca lo que falta', () => {
    const nodo = nuevoNodo(juego)
    expect(nodo.id).toBe('p3')
    expect(nodo.opciones.map((o) => o.id)).toEqual(['a', 'b'])
    const errores = erroresPorRuta({ ...juego, nodos: [...juego.nodos, nodo] })
    expect(errores.get('nodos.2.situacion')).toBe('Completa este campo.')
    expect(errores.get('nodos.2')).toBe('El paso no es alcanzable desde el inicio.')
  })
})
