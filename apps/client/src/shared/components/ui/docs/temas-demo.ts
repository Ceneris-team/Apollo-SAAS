import type { TemaEmpresa } from '@apollo/shared/src/utils/tema.util'

/** Temas de ejemplo para el catálogo (Storybook). No son empresas reales. */
export const TEMAS_DEMO: Record<string, { nombre: string; colores: TemaEmpresa | null }> = {
  apollo: { nombre: 'Apollo (por defecto)', colores: null },
  vino: {
    nombre: 'Empresa demo · vino',
    colores: { colorPrimario: '#7a1f5c', colorAcento: '#9d174d' },
  },
  verde: {
    nombre: 'Empresa demo · verde',
    colores: { colorPrimario: '#14532d', colorAcento: '#0f766e' },
  },
  naranja: {
    nombre: 'Empresa demo · naranja',
    colores: { colorPrimario: '#9a3412', colorAcento: '#c2410c' },
  },
}
