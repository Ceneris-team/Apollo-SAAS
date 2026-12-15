import { ConverseCommand, type ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { BedrockConverseProvider, type BedrockRuntime } from './bedrock-converse.provider';

class FakeBedrockRuntime implements BedrockRuntime {
  command?: ConverseCommand;
  options?: { abortSignal?: AbortSignal };

  async send(command: ConverseCommand, options?: { abortSignal?: AbortSignal }) {
    this.command = command;
    this.options = options;
    return {
      output: {
        message: { role: 'assistant', content: [{ text: '{"result":true}' }] },
      },
      stopReason: 'end_turn',
      usage: {
        inputTokens: 12,
        outputTokens: 4,
        totalTokens: 16,
        cacheReadInputTokens: 3,
        cacheWriteInputTokens: 2,
      },
      metrics: { latencyMs: 25 },
      $metadata: { requestId: 'bedrock-request' },
    } satisfies ConverseCommandOutput;
  }
}

describe('BedrockConverseProvider', () => {
  it('uses Converse, adds a cache point to the stable prompt and returns usage metadata', async () => {
    const runtime = new FakeBedrockRuntime();
    const provider = new BedrockConverseProvider(runtime);

    await expect(
      provider.complete({
        modelId: 'bedrock-model',
        messages: [
          { role: 'system', content: 'Stable instructions' },
          { role: 'user', content: 'User prompt' },
        ],
        maxTokens: 128,
        timeoutMs: 10_000,
        cacheAfterMessageIndex: 0,
      }),
    ).resolves.toEqual({
      content: '{"result":true}',
      usage: {
        inputTokens: 12,
        outputTokens: 4,
        cacheReadInputTokens: 3,
        cacheWriteInputTokens: 2,
      },
      requestId: 'bedrock-request',
    });

    expect(runtime.command?.input).toMatchObject({
      modelId: 'bedrock-model',
      system: [{ text: 'Stable instructions' }],
      messages: [
        {
          role: 'user',
          content: [{ text: 'User prompt' }, { cachePoint: { type: 'default' } }],
        },
      ],
      inferenceConfig: { maxTokens: 128 },
    });
    expect(runtime.options?.abortSignal?.aborted).toBe(false);
  });
});
