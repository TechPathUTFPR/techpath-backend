import { Module } from '@nestjs/common';
import { PerguntasController } from './perguntas.controller.js';
import { PerguntasService } from './perguntas.service.js';

@Module({
  controllers: [PerguntasController],
  providers: [PerguntasService],
  exports: [PerguntasService],
})
export class PerguntasModule {}
