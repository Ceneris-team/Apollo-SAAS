import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiGatewayConfigService } from './ai-gateway.config';
import { calcularCostoUsd } from './coste-ia';
import {
  AI_MODEL_PROVIDERS,
  type AiGatewayRequest,
  type AiModelProvider,
} from './ai-gateway.types';

@Injectable()
export class AiGatewayService {
  constructor(
    @Inject(AI_MODEL_PROVIDERS) private readonly providers: AiModelProvider[],
    private readonly config: AiGatewayConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async completar(request: AiGatewayRequest) {
    const configuration = this.config.read(request.operacion);
    const provider = this.providers.find(({ name }) => name === configuration.provider);
    if (!provider) {
      throw new ServiceUnavailableException(
        `El proveedor de IA "${configuration.provider}" no está configurado.`,
      );
    }

    const response = await provider.complete({
      modelId: configuration.modelId,
      messages: request.messages,
      maxTokens: request.maxTokens,
      timeoutMs: request.timeoutMs,
      cacheAfterMessageIndex: configuration.promptCaching
        ? request.cacheAfterMessageIndex
        : undefined,
    });
    const cost = calcularCostoUsd(response.usage, configuration.pricesUsdPerMillion);

    try {
      const registrar = () =>
        this.prisma.usoIaModelo.create({
          data: {
            empresaId: request.empresaId,
            capacitacionId: request.capacitacionId ?? null,
            generacionId: request.generacionId ?? null,
            propuestaId: request.propuestaId ?? null,
            usuarioId: request.usuarioId ?? null,
            proveedor: provider.name,
            modelo: configuration.modelId,
            operacion: request.operacion,
            tokensEntrada: response.usage.inputTokens,
            tokensSalida: response.usage.outputTokens,
            tokensCacheLectura: response.usage.cacheReadInputTokens,
            tokensCacheEscritura: response.usage.cacheWriteInputTokens,
            costoUsd: new Prisma.Decimal(cost),
            requestId: response.requestId,
          },
        });
      if (typeof this.prisma.withTenantContext === 'function') {
        await this.prisma.withTenantContext(request.empresaId, false, registrar);
      } else {
        await registrar();
      }
    } catch (error) {
      throw new ServiceUnavailableException(
        'No se pudo registrar el consumo de IA; la respuesta no se entregó.',
        { cause: error },
      );
    }

    return response.content;
  }
}
