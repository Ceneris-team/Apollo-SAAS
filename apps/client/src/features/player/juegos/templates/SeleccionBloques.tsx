import { seleccionPublicaSchema } from '@apollo/schemas'
import type { TemplateProps } from '../engine/TemplateRegistry'
import { Clasificacion } from '../clasificacion/Clasificacion'
import { Emparejar } from '../emparejar/Emparejar'

export function ClasificarBloques({
  data,
  assets,
  config,
  onSubmit,
  borrador,
  alCambiarBorrador,
}: TemplateProps) {
  const actividad = seleccionPublicaSchema.parse({
    templateId: 'classify_blocks',
    version: '1.0',
    data,
    assets,
    config,
  })
  return (
    <Clasificacion
      juego={{ columnas: actividad.data.opciones, tarjetas: actividad.data.items }}
      onVerify={onSubmit}
      borrador={borrador}
      alCambiar={alCambiarBorrador}
    />
  )
}

export function EmparejarBloques({
  data,
  assets,
  config,
  onSubmit,
  borrador,
  alCambiarBorrador,
}: TemplateProps) {
  const actividad = seleccionPublicaSchema.parse({
    templateId: 'match_pairs',
    version: '1.0',
    data,
    assets,
    config,
  })
  return (
    <Emparejar
      juego={{
        pares: actividad.data.items.map(({ id, texto, icono, imagenUrl, opcionesIds }) => ({
          id,
          opcionesIds,
          izquierda: imagenUrl
            ? { tipo: 'imagen', url: imagenUrl, textoAlternativo: texto }
            : { tipo: 'texto', texto, icono },
        })),
        opciones: actividad.data.opciones.map(({ id, texto, icono, imagenUrl }) => ({
          id,
          derecha: imagenUrl
            ? { tipo: 'imagen', url: imagenUrl, textoAlternativo: texto }
            : { tipo: 'texto', texto, icono },
        })),
      }}
      onVerify={onSubmit}
      borrador={borrador}
      alCambiar={alCambiarBorrador}
    />
  )
}
