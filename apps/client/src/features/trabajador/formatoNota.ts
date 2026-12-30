/** Muestra hasta dos decimales con coma, como los pesos y resultados. */
export const formatoNota = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')
