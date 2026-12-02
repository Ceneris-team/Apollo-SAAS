/**
 * HU-03: Prisma devuelve BigInt (bytes de almacenamiento) y JSON.stringify no
 * sabe serializarlo: sin esto, cualquier respuesta con una empresa fallaría.
 * Los valores usados (bytes, hasta 9 PB) caben sin pérdida en un número.
 */
declare global {
  interface BigInt {
    toJSON(): number;
  }
}

BigInt.prototype.toJSON = function (this: bigint) {
  return Number(this);
};

export {};
