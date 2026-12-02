import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { RespostasService } from './respostas.service.js';

/** Acesso direto a uma resposta (a criação é feita em POST /avaliacoes/:id/respostas). */
@Controller('respostas')
export class RespostasController {
  constructor(private readonly respostasService: RespostasService) {}

  @Get(':id')
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.respostasService.buscar(id);
  }

  @Patch(':id')
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.respostasService.atualizar(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remover(@Param('id', ParseUUIDPipe) id: string) {
    return this.respostasService.remover(id);
  }
}
