import { variablesTema, type TemaEmpresa } from '@apollo/shared/src/utils/tema.util'

/** Variables que el tema escribió en <html>, para poder retirarlas al cambiar o salir. */
let aplicadas: string[] = []

/**
 * HT-08: aplica los colores de marca de la empresa sobrescribiendo la capa semántica
 * de tokens (index.css) en <html>. Con null se vuelve al tema Apollo por defecto.
 */
export function aplicarTema(tema: TemaEmpresa | null | undefined) {
  const raiz = document.documentElement
  for (const nombre of aplicadas) raiz.style.removeProperty(nombre)
  const vars = variablesTema(tema)
  for (const [nombre, valor] of Object.entries(vars)) raiz.style.setProperty(nombre, valor)
  aplicadas = Object.keys(vars)
}
