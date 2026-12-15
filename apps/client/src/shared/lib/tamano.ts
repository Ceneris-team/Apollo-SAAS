/**
 * Tamaño de archivo legible: «2.22 GB», «750 MB», «1.5 MB» (unidades decimales,
 * como el límite de la empresa). DEF-40: los GB se redondean a 2 decimales; antes
 * se mostraba «2.223510974 GB». Mismo formato que los mensajes de la API
 * (apps/api/src/materiales/politica.ts).
 */
export function formatoTamano(bytes: number): string {
  const fmt = (n: number, decimales: number) =>
    n.toLocaleString('es-PE', { maximumFractionDigits: decimales })
  if (bytes >= 1_000_000_000) return `${fmt(bytes / 1_000_000_000, 2)} GB`
  if (bytes >= 1_000_000) return `${fmt(bytes / 1_000_000, 1)} MB`
  // DEF-65: un archivo pequeño ya no se muestra como «0 MB».
  if (bytes >= 1_000) return `${fmt(bytes / 1_000, 0)} KB`
  return `${fmt(bytes, 0)} ${bytes === 1 ? 'byte' : 'bytes'}`
}

/** DEF-64: «1 página», «2 páginas»; `plural` por defecto agrega «s». */
export function cantidad(n: number, singular: string, plural = `${singular}s`): string {
  return `${n.toLocaleString('es-PE')} ${n === 1 ? singular : plural}`
}
