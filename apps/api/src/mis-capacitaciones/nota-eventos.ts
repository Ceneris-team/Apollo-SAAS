import { z } from '@apollo/schemas';

const datosCalificacionV1 = z.object({
  algoritmo: z.literal(1),
  mejorNotaAnterior: z.number().min(0).max(20),
  aportes: z.array(z.object({ aciertos: z.array(z.boolean()) })),
});

export function recalcularNotaDesdeEvento(datos: unknown) {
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
