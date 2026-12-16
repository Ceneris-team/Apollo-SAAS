import type { FirmaCertificadoDto } from '@apollo/shared/src/dtos/firmas.dto'

export type EdicionFirma =
  { modo: 'crear' } | { modo: 'editar'; firma: FirmaCertificadoDto; imagenActual?: string }

export function firmaConfigurable(firma: FirmaCertificadoDto) {
  return Boolean(firma.cargo.trim() && !firma.sinImagen)
}

export type GuardarFirma = { nombre: string; cargo: string } & (
  { modo: 'crear'; imagen: File } | { modo: 'editar'; id: string; imagen?: File }
)
