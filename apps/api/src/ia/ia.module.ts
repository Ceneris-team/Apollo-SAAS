import { Module } from '@nestjs/common';
import { ClaudeService } from './claude.service';

/** Acceso a Claude para las generaciones con IA (HU-27 en adelante). */
@Module({ providers: [ClaudeService], exports: [ClaudeService] })
export class IaModule {}
