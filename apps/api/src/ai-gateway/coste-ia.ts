import { Prisma } from '../generated/prisma/client';
import type { AiProviderUsage } from './ai-gateway.types';

export interface PreciosIa {
  input: string;
  output: string;
  cacheRead: string;
  cacheWrite: string;
}

export function calcularCostoUsd(uso: AiProviderUsage, precios: PreciosIa) {
  const porMillon = new Prisma.Decimal(1_000_000);
  const costo = new Prisma.Decimal(uso.inputTokens)
    .mul(precios.input)
    .plus(new Prisma.Decimal(uso.outputTokens).mul(precios.output))
    .plus(new Prisma.Decimal(uso.cacheReadInputTokens).mul(precios.cacheRead))
    .plus(new Prisma.Decimal(uso.cacheWriteInputTokens).mul(precios.cacheWrite))
    .div(porMillon);

  return costo.toDecimalPlaces(12, Prisma.Decimal.ROUND_HALF_UP);
}
