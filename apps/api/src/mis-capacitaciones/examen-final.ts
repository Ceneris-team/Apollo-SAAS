/** HU-53: sorteo y forma de la evaluación final guardada en el avance. */
import { randomInt } from 'node:crypto';
import { z } from '@apollo/schemas';

/** Devuelve un entero en [0, max). Se inyecta en las pruebas. */
export type Azar = (max: number) => number;

const preguntaSorteada = z
  .object({ id: z.string().uuid(), opciones: z.array(z.string().min(1).max(80)).max(24) })
  .strict();

export const examenSchema = z
  .object({
    /** `reiniciadoEn` del intento (ISO); null en el primer intento. */
    intento: z.string().datetime().nullable(),
    /** `versionPreguntas` del curso al sortear: si el banco cambia, se sortea de nuevo. */
    version: z.number().int(),
    /** Plazo absoluto fijado por el servidor al iniciar, no cambia al recargar. */
    venceEn: z.string().datetime().nullable().optional(),
    vencido: z.boolean().optional(),
    /** Preguntas en el orden en que se muestran, con sus opciones barajadas. */
    preguntas: z.array(preguntaSorteada).max(100),
  })
  .strict();

export type ExamenFinal = z.infer<typeof examenSchema>;

export function examenVencido(examen: ExamenFinal | null, ahora: Date): boolean {
  return !!examen?.venceEn && ahora.getTime() >= Date.parse(examen.venceEn);
}

const anteriorSchema = z.array(z.string()).max(100);

/** Ids de las preguntas del intento anterior (vacío si no hubo o no es válido). */
export function preguntasAnteriores(guardado: unknown): string[] {
  const anterior = anteriorSchema.safeParse(guardado);
  return anterior.success ? anterior.data : [];
}

/** El examen guardado vale para el mismo intento y la misma versión del banco. */
export function examenVigente(
  guardado: unknown,
  intento: Date | null | undefined,
  version: number,
): ExamenFinal | null {
  const examen = examenSchema.safeParse(guardado);
  if (!examen.success) return null;
  if (examen.data.intento !== (intento?.toISOString() ?? null)) return null;
  return examen.data.version === version ? examen.data : null;
}

/** Fisher-Yates sobre una copia. */
export function barajar<T>(lista: readonly T[], azar: Azar = randomInt): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = azar(i + 1);
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

type PreguntaBanco = { id: string; tipo: string; opciones: readonly { id: string }[] };

/**
 * CA1: sortea `cantidad` preguntas del banco (todas si es null).
 * CA2: primero las que no salieron en el intento anterior; solo si el banco no
 * alcanza se completa con repetidas. El orden y las opciones se barajan siempre,
 * y nunca se repite el mismo orden del intento anterior.
 */
export function sortearExamen(
  banco: readonly PreguntaBanco[],
  cantidad: number | null,
  anterior: readonly string[],
  azar: Azar = randomInt,
) {
  const total = Math.min(cantidad ?? banco.length, banco.length);
  const previas = new Set(anterior);
  const nuevas = barajar(
    banco.filter(({ id }) => !previas.has(id)),
    azar,
  );
  const repetidas = barajar(
    banco.filter(({ id }) => previas.has(id)),
    azar,
  );
  const elegidas = barajar([...nuevas, ...repetidas].slice(0, total), azar);
  if (elegidas.length > 1 && elegidas.every(({ id }, i) => id === anterior[i]))
    elegidas.push(elegidas.shift()!);
  return elegidas.map(({ id, tipo, opciones }) => {
    const ids = opciones.map((opcion) => opcion.id);
    // Verdadero o falso conserva su orden natural.
    return { id, opciones: tipo === 'VERDADERO_FALSO' ? ids : barajar(ids, azar) };
  });
}
