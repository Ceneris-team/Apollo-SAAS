import { normalizeEvaluationContent, z } from '@apollo/schemas';
import type { RedondeoNota } from '../generated/prisma/enums';

/** HU-52: clave de la evaluación final (preguntas del banco sin cápsula). */
export const ACTIVIDAD_EVALUACION = 'EVALUACION';
export const REDONDEOS = ['DOS_DECIMALES', 'ENTERO_MEDIO_ARRIBA', 'ENTERO_TRUNCADO'] as const;

export type TipoActividad = 'VIDEO' | 'PANTALLA' | 'JUEGO' | 'EVALUACION';
export interface ActividadCalificable {
  /** Id de la cápsula, o `EVALUACION` para la evaluación final. */
  id: string;
  tipo: TipoActividad;
  titulo: string;
  /** Preguntas o elementos del juego que la componen. */
  elementos: number;
}

interface CapsulaActividad {
  id: string;
  tipo: 'VIDEO' | 'DIAPOSITIVAS' | 'JUEGO';
  titulo: string;
  /** Solo juegos: la revisión más reciente (la que se publica con el curso). */
  revisionesJuego?: { contenido: unknown }[];
}

/** Elementos calificables del juego; 0 si no califica (visor de documento) o aún no es válido. */
export function elementosJuego(contenido: unknown) {
  try {
    const juego = normalizeEvaluationContent(contenido);
    if (juego.templateId === 'document_viewer') return 0;
    return 'steps' in juego.data ? juego.data.steps.length : juego.data.items.length;
  } catch (error) {
    if (error instanceof z.ZodError) return 0;
    throw error;
  }
}

/**
 * Actividades que suman a la nota, en el orden del recorrido y con la evaluación al final:
 * las preguntas de cada video y de cada pantalla propia, cada minijuego con puntaje y
 * las preguntas sueltas del banco.
 */
export function actividadesCalificables(
  capsulas: readonly CapsulaActividad[],
  preguntas: readonly { capsulaId: string | null }[],
): ActividadCalificable[] {
  const porCapsula = new Map<string | null, number>();
  for (const { capsulaId } of preguntas)
    porCapsula.set(capsulaId, (porCapsula.get(capsulaId) ?? 0) + 1);
  const actividades: ActividadCalificable[] = [];
  for (const capsula of capsulas) {
    const elementos =
      capsula.tipo === 'JUEGO'
        ? elementosJuego(capsula.revisionesJuego?.[0]?.contenido)
        : (porCapsula.get(capsula.id) ?? 0);
    if (!elementos) continue;
    const tipo = capsula.tipo === 'DIAPOSITIVAS' ? 'PANTALLA' : capsula.tipo;
    actividades.push({ id: capsula.id, tipo, titulo: capsula.titulo, elementos });
  }
  const sueltas = porCapsula.get(null) ?? 0;
  if (sueltas)
    actividades.push({
      id: ACTIVIDAD_EVALUACION,
      tipo: 'EVALUACION',
      titulo: 'Evaluación final',
      elementos: sueltas,
    });
  return actividades;
}

export type PesosNota = Record<string, number>;
const pesosSchema = z.record(z.string(), z.number());

/** Lee la columna `pesos_nota`; null si no hay pesos configurados. */
export function leerPesos(valor: unknown): PesosNota | null {
  const pesos = pesosSchema.safeParse(valor);
  return pesos.success ? pesos.data : null;
}

/** Porcentaje en centésimas (25.5 % → 2550) para sumar sin errores de coma flotante. */
const centesimas = (peso: number) => Math.round(peso * 100);
const formatoPorcentaje = (centesimasPeso: number) =>
  `${String(centesimasPeso / 100).replace('.', ',')} %`;

/**
 * CA1: devuelve qué impide guardar los pesos, o null si son válidos. Cada actividad
 * calificable lleva un peso de 0 a 100 con hasta dos decimales y la suma es 100 %.
 */
export function errorPesos(
  actividades: readonly ActividadCalificable[],
  pesos: PesosNota,
): string | null {
  if (!actividades.length) return 'La capacitación aún no tiene actividades con nota.';
  const ids = new Set(actividades.map(({ id }) => id));
  if (Object.keys(pesos).some((id) => !ids.has(id)) || actividades.some(({ id }) => !(id in pesos)))
    return 'Las actividades de la capacitación cambiaron: revisa los pesos.';
  for (const peso of Object.values(pesos))
    if (
      !Number.isFinite(peso) ||
      peso < 0 ||
      peso > 100 ||
      Math.abs(peso * 100 - centesimas(peso)) > 1e-6
    )
      return 'Cada peso debe ser un porcentaje de 0 a 100, con hasta dos decimales.';
  const diferencia =
    10000 - Object.values(pesos).reduce((suma, peso) => suma + centesimas(peso), 0);
  if (diferencia > 0)
    return `Los pesos deben sumar 100 %. Faltan ${formatoPorcentaje(diferencia)}.`;
  if (diferencia < 0)
    return `Los pesos deben sumar 100 %. Sobran ${formatoPorcentaje(-diferencia)}.`;
  return null;
}

/** Fórmula anterior a HU-52: cada pregunta o juego pesa igual; un juego reparte su peso entre sus elementos. */
export function notaSobreVeinte(preguntas: readonly (readonly boolean[])[]) {
  if (!preguntas.length) return 20;
  const base = Math.floor(2000 / preguntas.length);
  const sobrantes = 2000 % preguntas.length;
  const centimos = preguntas.reduce((suma, partes, i) => {
    const peso = base + Number(i < sobrantes);
    const pesoParte = Math.floor(peso / partes.length);
    const residuo = peso % partes.length;
    return partes.reduce(
      (total, correcta, j) => total + (correcta ? pesoParte + Number(j < residuo) : 0),
      suma,
    );
  }, 0);
  return centimos / 100;
}

// Tolerancia para que 13.005 (que en binario es 13.00499…) redondee hacia arriba.
const EPSILON = 1e-9;

/** Redondea una nota exacta sobre 20 según la regla de la capacitación. */
export function redondearNota(nota: number, modo: RedondeoNota) {
  if (modo === 'ENTERO_MEDIO_ARRIBA') return Math.floor(nota + 0.5 + EPSILON);
  if (modo === 'ENTERO_TRUNCADO') return Math.floor(nota + EPSILON);
  return Math.floor(nota * 100 + 0.5 + EPSILON) / 100;
}

/**
 * CA2: nota de 0 a 20. Con pesos, cada actividad aporta su porcentaje multiplicado por la
 * fracción de aciertos de sus elementos; sin pesos se usa la fórmula anterior. Una actividad
 * con peso que en el intento no tuvo elementos calificables (p. ej. el juego se cambió a un
 * visor de documento) se considera completa.
 */
export function calcularNota(
  porActividad: ReadonlyMap<string, readonly boolean[]>,
  pesos: PesosNota | null,
  redondeo: RedondeoNota,
  /** Orden de la fórmula anterior: cada pregunta y cada juego como una entrada. */
  sinPesos: readonly (readonly boolean[])[],
) {
  if (!pesos) return redondearNota(notaSobreVeinte(sinPesos), redondeo);
  let centesimasLogradas = 0;
  for (const [id, peso] of Object.entries(pesos)) {
    const aciertos = porActividad.get(id) ?? [];
    const fraccion = aciertos.length ? aciertos.filter(Boolean).length / aciertos.length : 1;
    centesimasLogradas += centesimas(peso) * fraccion;
  }
  return redondearNota(Math.min(20, (centesimasLogradas * 20) / 10000), redondeo);
}
