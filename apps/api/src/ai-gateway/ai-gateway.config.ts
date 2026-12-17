import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export interface AiGatewayConfiguration {
  provider: string;
  modelId: string;
  promptCaching: boolean;
  pricesUsdPerMillion: {
    input: string;
    output: string;
    cacheRead: string;
    cacheWrite: string;
  };
}

@Injectable()
export class AiGatewayConfigService {
  read(operacion?: string): AiGatewayConfiguration {
    const escenario = operacion === 'GENERAR_ESCENARIO';
    const modeloEscenario = escenario
      ? process.env.AI_GATEWAY_SCENARIO_MODEL_ID?.trim()
      : undefined;
    const modelId = modeloEscenario || process.env.AI_GATEWAY_MODEL_ID?.trim();
    if (!modelId) {
      throw new ServiceUnavailableException(
        'La generación con IA no está configurada: falta AI_GATEWAY_MODEL_ID.',
      );
    }
    const prefijoPrecios = modeloEscenario ? 'AI_GATEWAY_SCENARIO_' : 'AI_GATEWAY_';

    return {
      provider: process.env.AI_GATEWAY_PROVIDER?.trim().toLowerCase() || 'bedrock',
      modelId,
      promptCaching: this.readPromptCaching(),
      pricesUsdPerMillion: {
        input: this.readPrice(`${prefijoPrecios}INPUT_USD_PER_MILLION`),
        output: this.readPrice(`${prefijoPrecios}OUTPUT_USD_PER_MILLION`),
        cacheRead: this.readPrice(`${prefijoPrecios}CACHE_READ_USD_PER_MILLION`),
        cacheWrite: this.readPrice(`${prefijoPrecios}CACHE_WRITE_USD_PER_MILLION`),
      },
    };
  }

  private readPromptCaching() {
    const value = process.env.AI_GATEWAY_PROMPT_CACHING?.trim().toLowerCase();
    if (value === undefined || value === '') return true;
    if (value === 'true') return true;
    if (value === 'false') return false;
    throw new ServiceUnavailableException('AI_GATEWAY_PROMPT_CACHING debe ser true o false.');
  }

  private readPrice(name: string) {
    const value = process.env[name]?.trim();
    if (!value || !/^(?:\d+\.?\d*|\.\d+)$/.test(value)) {
      throw new ServiceUnavailableException(
        `La generación con IA no está configurada correctamente: falta ${name}.`,
      );
    }
    return value;
  }
}
