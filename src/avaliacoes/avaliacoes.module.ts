import { Module } from '@nestjs/common';
import { AvaliacoesController } from './avaliacoes.controller.js';
import { AvaliacoesService } from './avaliacoes.service.js';
import { RespostasController } from './respostas.controller.js';
import { RespostasService } from './respostas.service.js';

@Module({
  controllers: [AvaliacoesController, RespostasController],
  providers: [AvaliacoesService, RespostasService],
  exports: [AvaliacoesService, RespostasService],
})
export class AvaliacoesModule {}
