import { createContext, useContext } from 'react'

export type ModoTema = 'light' | 'dark' | 'system'
export type ModoResuelto = Exclude<ModoTema, 'system'>

export const CLAVE_MODO_TEMA = 'apollo-modo-tema'
export const PREFERENCIA_OSCURA = '(prefers-color-scheme: dark)'

export interface EstadoModoTema {
  modo: ModoTema
  resuelto: ModoResuelto
  cambiarModo: (modo: ModoTema) => void
}

export const ContextoModoTema = createContext<EstadoModoTema | null>(null)

export function normalizarModo(modo: string | null): ModoTema {
  return modo === 'light' || modo === 'dark' ? modo : 'system'
}

export function useModoTema() {
  const contexto = useContext(ContextoModoTema)
  if (!contexto) throw new Error('useModoTema requiere ModoTemaProvider.')
  return contexto
}
