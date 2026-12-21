export const AI_MODEL_PROVIDERS = Symbol('AI_MODEL_PROVIDERS');

export type AiRole = 'system' | 'user' | 'assistant';

export interface AiMessage {
  role: AiRole;
  content: string;
}

export interface AiGatewayRequest {
  empresaId: string;
  capacitacionId?: string;
  generacionId?: string;
  propuestaId?: string;
  usuarioId?: string;
  operacion: string;
  messages: AiMessage[];
  maxTokens: number;
  timeoutMs: number;
  cacheAfterMessageIndex?: number;
  modelId?: string;
}

export interface AiProviderRequest {
  modelId: string;
  messages: AiMessage[];
  maxTokens: number;
  timeoutMs: number;
  cacheAfterMessageIndex?: number;
}

export interface AiProviderUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheWriteInputTokens: number;
}

export interface AiProviderResponse {
  content: string;
  usage: AiProviderUsage;
  requestId: string | null;
}

export interface AiModelProvider {
  readonly name: string;
  complete(request: AiProviderRequest): Promise<AiProviderResponse>;
}
