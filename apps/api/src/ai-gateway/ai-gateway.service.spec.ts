import { Test } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiGatewayConfigService } from './ai-gateway.config';
import { calcularCostoUsd } from './coste-ia';
import { AiGatewayService } from './ai-gateway.service';
import { AI_MODEL_PROVIDERS, type AiModelProvider } from './ai-gateway.types';

const ENV_KEYS = [
  'AI_GATEWAY_PROVIDER',
  'AI_GATEWAY_MODEL_ID',
  'AI_GATEWAY_PROMPT_CACHING',
  'AI_GATEWAY_INPUT_USD_PER_MILLION',
  'AI_GATEWAY_OUTPUT_USD_PER_MILLION',
  'AI_GATEWAY_CACHE_READ_USD_PER_MILLION',
  'AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION',
  'AI_GATEWAY_SCENARIO_MODEL_ID',
  'AI_GATEWAY_SCENARIO_INPUT_USD_PER_MILLION',
  'AI_GATEWAY_SCENARIO_OUTPUT_USD_PER_MILLION',
  'AI_GATEWAY_SCENARIO_CACHE_READ_USD_PER_MILLION',
  'AI_GATEWAY_SCENARIO_CACHE_WRITE_USD_PER_MILLION',
] as const;

describe('AiGatewayService', () => {
  const originalEnvironment = new Map(ENV_KEYS.map((key) => [key, process.env[key]]));

  beforeEach(() => {
    delete process.env.AI_GATEWAY_SCENARIO_MODEL_ID;
    delete process.env.AI_GATEWAY_SCENARIO_INPUT_USD_PER_MILLION;
    delete process.env.AI_GATEWAY_SCENARIO_OUTPUT_USD_PER_MILLION;
    delete process.env.AI_GATEWAY_SCENARIO_CACHE_READ_USD_PER_MILLION;
    delete process.env.AI_GATEWAY_SCENARIO_CACHE_WRITE_USD_PER_MILLION;
    process.env.AI_GATEWAY_PROVIDER = 'bedrock';
    process.env.AI_GATEWAY_MODEL_ID = 'model-1';
    process.env.AI_GATEWAY_PROMPT_CACHING = 'true';
    process.env.AI_GATEWAY_INPUT_USD_PER_MILLION = '1';
    process.env.AI_GATEWAY_OUTPUT_USD_PER_MILLION = '2';
    process.env.AI_GATEWAY_CACHE_READ_USD_PER_MILLION = '0.1';
    process.env.AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION = '1.25';
  });

  afterAll(() => {
    for (const [key, value] of originalEnvironment) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('records tenant, training, token usage and the estimated cost per response', async () => {
    const create = jest.fn().mockResolvedValue({});
    const provider: AiModelProvider = {
      name: 'bedrock',
      complete: jest.fn().mockResolvedValue({
        content: '{"ok":true}',
        usage: {
          inputTokens: 1000,
          outputTokens: 200,
          cacheReadInputTokens: 300,
          cacheWriteInputTokens: 100,
        },
        requestId: 'request-1',
      }),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AiGatewayService,
        AiGatewayConfigService,
        { provide: AI_MODEL_PROVIDERS, useValue: [provider] },
        {
          provide: PrismaService,
          useValue: { usoIaModelo: { create } },
        },
      ],
    }).compile();

    const gateway = moduleRef.get(AiGatewayService);
    await expect(
      gateway.completar({
        empresaId: 'company-1',
        capacitacionId: 'training-1',
        generacionId: 'generation-1',
        usuarioId: 'user-1',
        operacion: 'GENERAR_CAPSULAS',
        messages: [{ role: 'user', content: 'prompt' }],
        maxTokens: 500,
        timeoutMs: 1000,
      }),
    ).resolves.toBe('{"ok":true}');

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        empresaId: 'company-1',
        capacitacionId: 'training-1',
        generacionId: 'generation-1',
        usuarioId: 'user-1',
        proveedor: 'bedrock',
        modelo: 'model-1',
        operacion: 'GENERAR_CAPSULAS',
        tokensEntrada: 1000,
        tokensSalida: 200,
        tokensCacheLectura: 300,
        tokensCacheEscritura: 100,
        costoUsd: new Prisma.Decimal('0.001555'),
        requestId: 'request-1',
      }),
    });

    process.env.AI_GATEWAY_MODEL_ID = 'model-2';
    await gateway.completar({
      empresaId: 'company-1',
      operacion: 'GENERAR_CAPACITACION',
      messages: [{ role: 'user', content: 'second prompt' }],
      maxTokens: 100,
      timeoutMs: 1000,
    });
    expect(provider.complete).toHaveBeenLastCalledWith(
      expect.objectContaining({ modelId: 'model-2' }),
    );
    await moduleRef.close();
  });

  it('calculates cache read and write rates separately even when usage overlaps', () => {
    expect(
      calcularCostoUsd(
        {
          inputTokens: 1000,
          outputTokens: 200,
          cacheReadInputTokens: 300,
          cacheWriteInputTokens: 100,
        },
        { input: '1', output: '2', cacheRead: '0.1', cacheWrite: '1.25' },
      ),
    ).toEqual(new Prisma.Decimal('0.001555'));
    expect(
      calcularCostoUsd(
        {
          inputTokens: 20,
          outputTokens: 3,
          cacheReadInputTokens: 15,
          cacheWriteInputTokens: 6,
        },
        { input: '1', output: '2', cacheRead: '0.1', cacheWrite: '1.25' },
      ),
    ).toEqual(new Prisma.Decimal('0.000035'));
  });

  it('uses the dedicated Sonnet model and token prices for decision scenarios', () => {
    process.env.AI_GATEWAY_SCENARIO_MODEL_ID = 'sonnet-model';
    process.env.AI_GATEWAY_SCENARIO_INPUT_USD_PER_MILLION = '3';
    process.env.AI_GATEWAY_SCENARIO_OUTPUT_USD_PER_MILLION = '15';
    process.env.AI_GATEWAY_SCENARIO_CACHE_READ_USD_PER_MILLION = '0.3';
    process.env.AI_GATEWAY_SCENARIO_CACHE_WRITE_USD_PER_MILLION = '3.75';

    expect(new AiGatewayConfigService().read('GENERAR_ESCENARIO')).toMatchObject({
      modelId: 'sonnet-model',
      pricesUsdPerMillion: {
        input: '3',
        output: '15',
        cacheRead: '0.3',
        cacheWrite: '3.75',
      },
    });
  });
});
