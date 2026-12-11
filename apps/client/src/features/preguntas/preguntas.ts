import { CircleCheck, ListChecks, ToggleRight, type LucideIcon } from 'lucide-react'
import type {
  GuardarPreguntaDto,
  OpcionPreguntaDto,
  PreguntaDto,
  TipoPregunta,
} from '@apollo/shared/src/dtos/pregunta.dto'
import { materialApi } from '../admin/capacitaciones/subidaMaterial'

export { ErrorApi } from '../admin/capacitaciones/subidaMaterial'

export const preguntasApi = <T>(cursoId: string, ruta = '', method = 'GET', body?: unknown) =>
  materialApi<T>(`/api/capacitaciones/${cursoId}/preguntas${ruta ? `/${ruta}` : ''}`, method, body)

/** Mismas reglas que `apps/api/src/preguntas/politica.ts`, para avisar antes de enviar. */
export const REGLAS = {
  minOpciones: 2,
  maxOpciones: 6,
  maxTextoOpcion: 200,
  maxEnunciado: 500,
  maxExplicacion: 1000,
  separacionSeg: 5,
}

export const TIPOS_PREGUNTA: Record<
  TipoPregunta,
  { nombre: string; descripcion: string; icono: LucideIcon; corto: string }
> = {
  OPCION_UNICA: {
    nombre: 'Una correcta',
    descripcion: 'Varias opciones, solo una es la respuesta.',
    icono: CircleCheck,
    corto: 'Una correcta',
  },
  OPCION_MULTIPLE: {
    nombre: 'Varias correctas',
    descripcion: 'El trabajador debe marcar todas las correctas.',
    icono: ListChecks,
    corto: 'Varias correctas',
  },
  VERDADERO_FALSO: {
    nombre: 'Verdadero o falso',
    descripcion: 'Una afirmación que es verdadera o falsa.',
    icono: ToggleRight,
    corto: 'V / F',
  },
}

export interface Borrador {
  tipo: TipoPregunta
  enunciado: string
  /** Opciones propias (única / varias). En V/F se ignoran. */
  opciones: { clave: string; texto: string; correcta: boolean }[]
  esVerdadera: boolean | null
  explicacion: string
  enVideo: boolean
  enPantalla?: boolean
  capsulaId: string
  segundo: number | null
}

let contador = 0
export const nuevaOpcion = (texto = '', correcta = false) => ({
  clave: `o${++contador}`,
  texto,
  correcta,
})

export function borradorVacio(): Borrador {
  return {
    tipo: 'OPCION_UNICA',
    enunciado: '',
    opciones: [nuevaOpcion(), nuevaOpcion()],
    esVerdadera: null,
    explicacion: '',
    enVideo: false,
    capsulaId: '',
    segundo: null,
  }
}

export function borradorDe(p: PreguntaDto): Borrador {
  const vf = p.tipo === 'VERDADERO_FALSO'
  return {
    tipo: p.tipo,
    enunciado: p.enunciado,
    opciones: vf
      ? [nuevaOpcion(), nuevaOpcion()]
      : p.opciones.map((o) => nuevaOpcion(o.texto, o.correcta)),
    esVerdadera: vf ? (p.opciones.find((o) => o.id === 'v')?.correcta ?? null) : null,
    explicacion: p.explicacion,
    enVideo: !!p.capsulaId && p.segundo !== null,
    enPantalla: !!p.capsulaId && p.segundo === null,
    capsulaId: p.capsulaId ?? '',
    segundo: p.segundo,
  }
}

/** Al cambiar de tipo se conserva lo que siga sirviendo (enunciado, explicación, textos de opciones). */
export function cambiarTipo(b: Borrador, tipo: TipoPregunta): Borrador {
  if (tipo === b.tipo) return b
  let opciones = b.opciones
  if (tipo === 'OPCION_UNICA') {
    const primera = opciones.findIndex((o) => o.correcta)
    opciones = opciones.map((o, i) => ({ ...o, correcta: i === primera }))
  }
  if (tipo === 'OPCION_MULTIPLE')
    while (opciones.length < REGLAS.minOpciones + 1) opciones = [...opciones, nuevaOpcion()]
  return { ...b, tipo, opciones }
}

const normalizar = (t: string) => t.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es')

export type CampoError = 'enunciado' | 'opciones' | 'correctas' | 'explicacion' | 'momento'

/** Validación local con mensajes en lenguaje humano (la API vuelve a validar todo). */
export function validar(
  b: Borrador,
  otrosSegundos: number[],
  fragmento?: { inicioSeg: number; finSeg: number },
) {
  const e: Partial<Record<CampoError, string>> = {}
  if (!b.enunciado.trim()) e.enunciado = 'Escribe la pregunta o la afirmación.'
  else if (b.enunciado.trim().length > REGLAS.maxEnunciado)
    e.enunciado = `Máximo ${REGLAS.maxEnunciado} caracteres.`
  if (b.tipo === 'VERDADERO_FALSO') {
    if (b.esVerdadera === null) e.correctas = 'Indica si la afirmación es verdadera o falsa.'
  } else {
    const multiple = b.tipo === 'OPCION_MULTIPLE'
    const minimo = multiple ? REGLAS.minOpciones + 1 : REGLAS.minOpciones
    const textos = b.opciones.map((o) => normalizar(o.texto))
    const correctas = b.opciones.filter((o) => o.correcta).length
    if (b.opciones.length < minimo) e.opciones = `Escribe al menos ${minimo} opciones.`
    else if (textos.some((t) => !t))
      e.opciones = 'Completa el texto de todas las opciones o quita las vacías.'
    else if (b.opciones.some((o) => o.texto.trim().length > REGLAS.maxTextoOpcion))
      e.opciones = `Cada opción admite hasta ${REGLAS.maxTextoOpcion} caracteres.`
    else if (new Set(textos).size !== textos.length) e.opciones = 'Hay dos opciones iguales.'
    if (!multiple && correctas !== 1) e.correctas = 'Marca cuál es la opción correcta.'
    if (multiple && correctas < 2)
      e.correctas = 'Marca al menos dos opciones correctas. Si solo hay una, usa «Una correcta».'
    if (multiple && correctas >= 2 && correctas === b.opciones.length)
      e.correctas = 'Marcaste todas como correctas: deja al menos una incorrecta.'
  }
  if (!b.explicacion.trim())
    e.explicacion = 'Explica por qué esa es la respuesta: el trabajador la verá al responder.'
  else if (b.explicacion.trim().length > REGLAS.maxExplicacion)
    e.explicacion = `Máximo ${REGLAS.maxExplicacion} caracteres.`
  if (b.enVideo) {
    if (!b.capsulaId) e.momento = 'Elige la cápsula de video.'
    else if (b.segundo === null) e.momento = 'Elige el momento en que aparecerá la pregunta.'
    else if (fragmento && (b.segundo < fragmento.inicioSeg || b.segundo > fragmento.finSeg - 1))
      e.momento = 'El momento debe estar dentro del fragmento de la cápsula.'
    else {
      const cercana = otrosSegundos.find((s) => Math.abs(s - b.segundo!) < REGLAS.separacionSeg)
      if (cercana !== undefined)
        e.momento = `Muy cerca de otra pregunta (en ${tiempoCorto(cercana)}). Deja al menos ${REGLAS.separacionSeg} segundos.`
    }
  }
  if (b.enPantalla && !b.capsulaId) e.momento = 'Elige la pantalla.'
  return e
}

export function cuerpo(b: Borrador, version: number): GuardarPreguntaDto {
  const vf = b.tipo === 'VERDADERO_FALSO'
  return {
    tipo: b.tipo,
    enunciado: b.enunciado.trim(),
    ...(vf
      ? { esVerdadera: !!b.esVerdadera }
      : { opciones: b.opciones.map((o) => ({ texto: o.texto.trim(), correcta: o.correcta })) }),
    explicacion: b.explicacion.trim(),
    capsulaId: b.enVideo || b.enPantalla ? b.capsulaId : null,
    segundo: b.enVideo ? b.segundo : null,
    version,
  }
}

/** Opciones tal como las verá el trabajador (sirve para la vista previa en vivo). */
export function opcionesVisibles(b: Borrador): OpcionPreguntaDto[] {
  if (b.tipo === 'VERDADERO_FALSO')
    return [
      { id: 'v', texto: 'Verdadero', correcta: b.esVerdadera === true },
      { id: 'f', texto: 'Falso', correcta: b.esVerdadera === false },
    ]
  return b.opciones.map((o, i) => ({
    id: 'abcdef'[i] ?? String(i),
    texto: o.texto,
    correcta: o.correcta,
  }))
}

/** 75.4 → "1:15.4" cuando hay décimas; "1:15" si no. */
export function tiempoCorto(seg: number) {
  const entero = Math.floor(seg),
    decima = Math.round((seg - entero) * 10)
  const base = `${Math.floor(entero / 60)}:${String(entero % 60).padStart(2, '0')}`
  return decima ? `${base}.${decima}` : base
}
