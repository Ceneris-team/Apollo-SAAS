/**
 * Tamaño de archivo legible: «2.22 GB», «750 MB», «1.5 MB» (unidades decimales,
 * como el límite de la empresa). DEF-40: los GB se redondean a 2 decimales; antes
 * se mostraba «2.223510974 GB». Mismo formato que los mensajes de la API
 * (apps/api/src/materiales/politica.ts).
 */
export function formatoTamano(bytes: number): string {
  return bytes >= 1_000_000_000
    ? `${(bytes / 1_000_000_000).toLocaleString('es-PE', { maximumFractionDigits: 2 })} GB`
    : `${(bytes / 1_000_000).toLocaleString('es-PE', { maximumFractionDigits: 1 })} MB`
}
