import { gameContractSchema, normalizeEvaluationContent, iconosJuego, z } from '@apollo/schemas'

export type JuegoDraft = ReturnType<typeof normalizeEvaluationContent>
export type PlantillaJuego = JuegoDraft['templateId']
export type Elemento = {
  id: string
  texto: string
  consecuencia?: string
  icono?: (typeof iconosJuego)[number]
  imagenUrl?: string
}
export type Paso = Elemento & { explanation: string }
export type Item = Paso & { opcionesIds: string[]; correctaId: string }

export const plantillasJuego: Record<PlantillaJuego, { titulo: string; descripcion: string }> = {
  drag_drop_blocks: {
    titulo: 'Ordenar pasos',
    descripcion: 'Organiza los pasos en la secuencia correcta.',
  },
  match_pairs: {
    titulo: 'Emparejar elementos',
    descripcion: 'Relaciona cada pieza con su pareja correcta.',
  },
  classify_blocks: {
    titulo: 'Clasificación',
    descripcion: 'Distribuye las tarjetas en categorías.',
  },
  true_false: {
    titulo: 'Verdadero o falso',
    descripcion: 'Marca la veracidad de cada afirmación.',
  },
  decision_scenario: {
    titulo: 'Escenario de decisión',
    descripcion: 'Plantea situaciones con distintas decisiones.',
  },
  document_viewer: {
    titulo: 'Visor de documentos',
    descripcion: 'Configura la lectura de un PDF.',
  },
}

export function nuevoElemento(texto = ''): Elemento {
  return { id: crypto.randomUUID(), texto }
}
export function nuevoPaso(): Paso {
  return { ...nuevoElemento(), explanation: '' }
}
export function nuevoItem(opciones: Elemento[], correctaId = ''): Item {
  return { ...nuevoPaso(), opcionesIds: opciones.map(({ id }) => id), correctaId }
}

export function nuevoJuego(templateId: PlantillaJuego): JuegoDraft {
  const base = {
    version: '1.0' as const,
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
  }
  if (templateId === 'drag_drop_blocks')
    return { ...base, templateId, data: { steps: Array.from({ length: 3 }, nuevoPaso) } }
  if (templateId === 'document_viewer')
    return {
      ...base,
      templateId,
      assets: { pdf: '' },
      data: { title: '', documentAsset: 'pdf', pages: 1 },
    }
  const opciones =
    templateId === 'true_false'
      ? [nuevoElemento('Verdadero'), nuevoElemento('Falso')]
      : Array.from({ length: templateId === 'match_pairs' ? 3 : 2 }, () => nuevoElemento())
  const items =
    templateId === 'match_pairs'
      ? opciones.map(({ id }) => nuevoItem(opciones, id))
      : templateId === 'classify_blocks'
        ? Array.from({ length: 4 }, (_, i) => nuevoItem(opciones, opciones[i % opciones.length].id))
        : Array.from({ length: templateId === 'true_false' ? 5 : 1 }, () => nuevoItem(opciones))
  return {
    ...base,
    templateId,
    data: { opciones, items, ...(templateId === 'true_false' ? { segundos: 20 } : {}) },
  }
}

// Un borrador también debe poder abrirse cuando las reglas de validación se
// endurecieron después de guardarlo. Solo se tolera la forma estructural conocida.
const elemento = z
  .object({
    id: z.string(),
    texto: z.string(),
    consecuencia: z.string().optional(),
    icono: z.enum(iconosJuego).optional(),
    imagenUrl: z.string().optional(),
  })
  .strict()
const paso = elemento.extend({ explanation: z.string().default('') })
const item = paso.extend({ opcionesIds: z.array(z.string()), correctaId: z.string().default('') })
export function leerJuegoDraft(contenido: unknown): JuegoDraft {
  try {
    return normalizeEvaluationContent(contenido)
  } catch {
    /* permitir corregir contenido histórico */
  }
  const legacy = z
    .object({
      type: z.literal('ordenar'),
      version: z.literal(1),
      content: z
        .object({
          steps: z.array(
            z
              .object({
                id: z.string(),
                text: z.string(),
                explanation: z.string().default(''),
                icono: z.enum(iconosJuego).optional(),
              })
              .strict(),
          ),
        })
        .strict(),
    })
    .strict()
    .safeParse(contenido)
  if (legacy.success) {
    const steps = legacy.data.content.steps.map(({ text, id, explanation, icono }) => ({
      id: id!,
      texto: text!,
      explanation: explanation!,
      icono,
    }))
    return {
      templateId: 'drag_drop_blocks',
      version: '1.0',
      config: { pointsPerHit: 1, passingScore: steps.length, requireCompletion: true },
      data: { steps },
    }
  }
  const base = gameContractSchema.parse(contenido)
  if (base.version !== '1.0')
    throw new Error('Esta versión del juego no tiene un editor compatible.')
  if (base.templateId === 'drag_drop_blocks')
    return {
      ...base,
      templateId: base.templateId,
      version: '1.0',
      data: z
        .object({ steps: z.array(paso) })
        .strict()
        .parse(base.data),
    } as JuegoDraft
  if (base.templateId === 'document_viewer')
    return {
      ...base,
      templateId: base.templateId,
      version: '1.0',
      assets: base.assets ?? {},
      data: z
        .object({ title: z.string(), documentAsset: z.string(), pages: z.number() })
        .strict()
        .parse(base.data),
    } as JuegoDraft
  const templateId = z
    .enum(['match_pairs', 'classify_blocks', 'true_false', 'decision_scenario'])
    .parse(base.templateId)
  return {
    ...base,
    templateId,
    version: '1.0',
    data: z
      .object({
        opciones: z.array(elemento),
        items: z.array(item),
        segundos: z.number().optional(),
      })
      .strict()
      .parse(base.data),
  } as JuegoDraft
}

export function moverElemento<T>(lista: T[], indice: number, paso: -1 | 1): T[] {
  const destino = indice + paso
  if (destino < 0 || destino >= lista.length) return lista
  const copia = [...lista]
  ;[copia[indice], copia[destino]] = [copia[destino], copia[indice]]
  return copia
}
