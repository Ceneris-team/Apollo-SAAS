import { z } from '@apollo/schemas';
import {
  ACTIVIDAD_EVALUACION,
  calcularNota,
  leerPesos,
  notaSobreVeinte,
  pesosDelIntento,
  redondearNota,
  REDONDEOS,
  type TipoActividad,
} from '../capacitaciones/pesos-nota';

/** Datos del evento CURSO_CALIFICADO desde HU-52: aciertos por actividad y pesos aplicados. */
const calificacionV2 = z.object({
  algoritmo: z.literal(2),
  mejorNotaAnterior: z.number().min(0).max(20),
  aportes: z.array(z.object({ aciertos: z.array(z.boolean()) })),
  actividades: z.array(z.object({ id: z.string(), aciertos: z.array(z.boolean()) })),
  pesos: z.unknown(),
  redondeo: z.enum(REDONDEOS),
});

/** Antes de HU-52: solo los aportes (cada pregunta o juego pesa igual). */
const calificacionV1 = z.object({
  algoritmo: z.literal(1),
  mejorNotaAnterior: z.number().min(0).max(20),
  aportes: z.array(
    z.object({
      aciertos: z.array(z.boolean()),
      capsulaId: z.string().optional(),
      preguntaId: z.string().optional(),
    }),
  ),
});

export type Calificacion =
  | ({ version: 2 } & z.infer<typeof calificacionV2>)
  | ({ version: 1 } & z.infer<typeof calificacionV1>);

/** Lee los datos de un evento CURSO_CALIFICADO; null si no tienen un formato conocido. */
export function leerCalificacion(datos: unknown): Calificacion | null {
  const v2 = calificacionV2.safeParse(datos);
  if (v2.success) return { version: 2, ...v2.data };
  const v1 = calificacionV1.safeParse(datos);
  return v1.success ? { version: 1, ...v1.data } : null;
}

/** Nota que obtuvo el intento por sí solo (sin compararla con la mejor nota anterior). */
export function notaDelIntento(calificacion: Calificacion) {
  const sinPesos = calificacion.aportes.map(({ aciertos }) => aciertos);
  if (calificacion.version === 1) return notaSobreVeinte(sinPesos);
  const { actividades, pesos, redondeo } = calificacion;
  return calcularNota(
    new Map(actividades.map(({ id, aciertos }) => [id, aciertos])),
    leerPesos(pesos),
    redondeo,
    sinPesos,
  );
}

export interface CapsulaDetalle {
  id: string;
  tipo: string;
  titulo: string;
}

export interface ActividadDetalle {
  id: string;
  tipo: TipoActividad;
  titulo: string;
  /** Porcentaje de la nota final que representa la actividad. */
  peso: number;
  aciertos: number;
  total: number;
  /** Nota de la actividad de 0 a 20 (con dos decimales). */
  nota: number;
}

/**
 * HU-55 (CA2): nota de cada actividad calificada en el intento, en el orden del recorrido y
 * con la evaluación final al final. Usa los aciertos y los pesos guardados al calificar, así
 * el detalle corresponde exactamente a la nota registrada aunque el curso cambie después.
 */
export function detallePorActividad(
  calificacion: Calificacion,
  capsulas: readonly CapsulaDetalle[],
  capsulaDePregunta: ReadonlyMap<string, string | null>,
): ActividadDetalle[] {
  const porActividad = new Map<string, boolean[]>();
  if (calificacion.version === 2) {
    for (const { id, aciertos } of calificacion.actividades) porActividad.set(id, aciertos);
  } else {
    for (const aporte of calificacion.aportes) {
      const id =
        aporte.capsulaId ??
        (aporte.preguntaId !== undefined
          ? (capsulaDePregunta.get(aporte.preguntaId) ?? ACTIVIDAD_EVALUACION)
          : undefined);
      if (id) porActividad.set(id, [...(porActividad.get(id) ?? []), ...aporte.aciertos]);
    }
  }
  const pesos =
    (calificacion.version === 2 ? leerPesos(calificacion.pesos) : null) ??
    pesosDelIntento(null, capsulas, porActividad);
  const orden = new Map(capsulas.map(({ id }, i) => [id, i]));
  const posicion = (id: string) =>
    id === ACTIVIDAD_EVALUACION ? Number.MAX_SAFE_INTEGER : (orden.get(id) ?? capsulas.length);
  return [...porActividad]
    .filter(([, aciertos]) => aciertos.length)
    .sort(([a], [b]) => posicion(a) - posicion(b))
    .map(([id, aciertos]) => {
      const capsula = capsulas.find((c) => c.id === id);
      const tipo: TipoActividad =
        id === ACTIVIDAD_EVALUACION
          ? 'EVALUACION'
          : capsula?.tipo === 'JUEGO'
            ? 'JUEGO'
            : capsula?.tipo === 'DIAPOSITIVAS'
              ? 'PANTALLA'
              : 'VIDEO';
      const logrados = aciertos.filter(Boolean).length;
      return {
        id,
        tipo,
        titulo: id === ACTIVIDAD_EVALUACION ? 'Evaluación final' : (capsula?.titulo ?? 'Actividad'),
        peso: pesos[id] ?? 0,
        aciertos: logrados,
        total: aciertos.length,
        nota: redondearNota((logrados * 20) / aciertos.length, 'DOS_DECIMALES'),
      };
    });
}
