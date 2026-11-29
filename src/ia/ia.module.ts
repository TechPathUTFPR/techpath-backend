import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AvaliacoesModule } from '../avaliacoes/avaliacoes.module.js';
import { GeminiClient } from './gemini.client.js';
import { TrilhaIaController } from './trilha-ia.controller.js';
import { TrilhaIaService } from './trilha-ia.service.js';

@Module({
  imports: [AuthModule, AvaliacoesModule],
  controllers: [TrilhaIaController],
  providers: [TrilhaIaService, GeminiClient],
})
export class IaModule {}
