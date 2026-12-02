import { variablesTema, type TemaEmpresa } from '@apollo/shared/src/utils/tema.util'

/** Variables que el tema escribió en <html>, para poder retirarlas al cambiar o salir. */
let aplicadas: string[] = []

export function variablesMarca(tema: TemaEmpresa | null | undefined): Record<string, string> {
  return Object.fromEntries(
    Object.entries(variablesTema(tema)).map(([token, valor]) => [
      `--marca-${token.slice(2)}`,
      valor,
    ]),
  )
}

/**
 * Aplica la marca en <html>. Los tokens de CSS adaptan la marca al modo activo.
 */
export function aplicarTema(tema: TemaEmpresa | null | undefined) {
  const raiz = document.documentElement
  for (const nombre of aplicadas) raiz.style.removeProperty(nombre)
  const vars = variablesMarca(tema)
  for (const [nombre, valor] of Object.entries(vars)) raiz.style.setProperty(nombre, valor)
  aplicadas = Object.keys(vars)
}
