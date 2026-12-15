import { BadGatewayException, Inject, Injectable } from '@nestjs/common';
import {
  ConverseCommand,
  type ConverseCommandInput,
  type ConverseCommandOutput,
} from '@aws-sdk/client-bedrock-runtime';
import type { AiModelProvider, AiProviderRequest, AiProviderResponse } from './ai-gateway.types';

export const BEDROCK_RUNTIME_CLIENT = Symbol('BEDROCK_RUNTIME_CLIENT');

export interface BedrockRuntime {
  send(
    command: ConverseCommand,
    options?: { abortSignal?: AbortSignal },
  ): Promise<ConverseCommandOutput>;
}

@Injectable()
export class BedrockConverseProvider implements AiModelProvider {
  readonly name = 'bedrock';

  constructor(@Inject(BEDROCK_RUNTIME_CLIENT) private readonly client: BedrockRuntime) {}

  async complete(request: AiProviderRequest): Promise<AiProviderResponse> {
    const system: NonNullable<ConverseCommandInput['system']> = request.messages
      .filter((message) => message.role === 'system')
      .map((message) => ({ text: message.content }));

    const messages: NonNullable<ConverseCommandInput['messages']> = request.messages
      .filter((message) => message.role !== 'system')
      .map((message) => ({
        role: message.role,
        content: [{ text: message.content }],
      }));
    if (request.cacheAfterMessageIndex !== undefined) {
      const cacheIndex = request.cacheAfterMessageIndex;
      const cachedMessage = messages[cacheIndex];
      if (!Number.isInteger(cacheIndex) || !cachedMessage) {
        throw new BadGatewayException('El punto de caché no coincide con un mensaje del prompt.');
      }
      if (!cachedMessage.content) {
        throw new BadGatewayException('El mensaje del punto de caché no tiene contenido.');
      }
      cachedMessage.content.push({ cachePoint: { type: 'default' } });
    }

    const response = await this.client.send(
      new ConverseCommand({
        modelId: request.modelId,
        system,
        messages,
        inferenceConfig: { maxTokens: request.maxTokens },
      }),
      { abortSignal: AbortSignal.timeout(request.timeoutMs) },
    );

    const content = (response.output?.message?.content ?? [])
      .flatMap((block) => (typeof block.text === 'string' ? [block.text] : []))
      .join('');
    const usage = response.usage;
    if (
      typeof usage?.inputTokens !== 'number' ||
      typeof usage.outputTokens !== 'number' ||
      !Number.isInteger(usage.inputTokens) ||
      !Number.isInteger(usage.outputTokens) ||
      usage.inputTokens < 0 ||
      usage.outputTokens < 0
    ) {
      throw new BadGatewayException('Bedrock no devolvió un uso válido de tokens.');
    }

    const cacheReadInputTokens = usage.cacheReadInputTokens ?? 0;
    const cacheWriteInputTokens = usage.cacheWriteInputTokens ?? 0;
    if (
      !Number.isInteger(cacheReadInputTokens) ||
      !Number.isInteger(cacheWriteInputTokens) ||
      cacheReadInputTokens < 0 ||
      cacheWriteInputTokens < 0
    ) {
      throw new BadGatewayException('Bedrock devolvió un uso de caché inválido.');
    }

    return {
      content,
      usage: {
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cacheReadInputTokens,
        cacheWriteInputTokens,
      },
      requestId: response.$metadata.requestId ?? null,
    };
  }
}
