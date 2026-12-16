import { Module } from '@nestjs/common';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { AiGatewayConfigService } from './ai-gateway.config';
import { AiGatewayService } from './ai-gateway.service';
import { BEDROCK_RUNTIME_CLIENT, BedrockConverseProvider } from './bedrock-converse.provider';
import { AI_MODEL_PROVIDERS } from './ai-gateway.types';

@Module({
  providers: [
    AiGatewayConfigService,
    {
      provide: BEDROCK_RUNTIME_CLIENT,
      useFactory: () => new BedrockRuntimeClient({ region: process.env.AWS_REGION }),
    },
    BedrockConverseProvider,
    {
      provide: AI_MODEL_PROVIDERS,
      useFactory: (bedrock: BedrockConverseProvider) => [bedrock],
      inject: [BedrockConverseProvider],
    },
    AiGatewayService,
  ],
  exports: [AiGatewayService, AiGatewayConfigService],
})
export class AiGatewayModule {}
