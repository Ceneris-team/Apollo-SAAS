/** Srcset responsive for images stored in the company game bank. */
export function srcSetImagenBanco(url: string): string | undefined {
  const match = /^(\/api\/imagenes-banco\/[0-9a-f-]+)(?:\?.*)?$/i.exec(url)
  if (!match) return undefined
  return `${match[1]}?tamano=movil 480w, ${match[1]} 960w`
}
