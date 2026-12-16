import { z } from '@apollo/schemas';
import { calcularNota, leerPesos } from '../capacitaciones/pesos-nota';

const datosCalificacionV1 = z.object({
  algoritmo: z.literal(1),
  mejorNotaAnterior: z.number().min(0).max(20),
  aportes: z.array(z.object({ aciertos: z.array(z.boolean()) })),
});

export function recalcularNotaDesdeEvento(datos: unknown) {
  const v2 = z
    .object({
      algoritmo: z.literal(2),
      mejorNotaAnterior: z.number().min(0).max(20),
      aportes: z.array(z.object({ aciertos: z.array(z.boolean()) })),
      actividades: z.array(z.object({ id: z.string(), aciertos: z.array(z.boolean()) })),
      pesos: z.unknown(),
      redondeo: z.enum(['DOS_DECIMALES', 'ENTERO_MEDIO_ARRIBA', 'ENTERO_TRUNCADO']),
    })
    .safeParse(datos);
  if (v2.success) {
    const { aportes, actividades, pesos, redondeo, mejorNotaAnterior } = v2.data;
    const nota = calcularNota(
      new Map(actividades.map(({ id, aciertos }) => [id, aciertos])),
      leerPesos(pesos),
      redondeo,
      aportes.map(({ aciertos }) => aciertos),
    );
    return Math.max(nota, mejorNotaAnterior);
  }
  const { aportes, mejorNotaAnterior } = datosCalificacionV1.parse(datos);
  return Math.max(notaSobreVeinte(aportes.map(({ aciertos }) => aciertos)), mejorNotaAnterior);
}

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
