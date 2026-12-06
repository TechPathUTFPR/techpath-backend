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
  Post,
  Query,
} from '@nestjs/common';
import { EscopoAtual } from '../auth/decorators/current-user.decorator.js';
import type { Escopo } from '../auth/perfil.js';
import { PerguntasService } from './perguntas.service.js';
import type { PerguntasQuery } from './perguntas.service.js';

@Controller('perguntas')
export class PerguntasController {
  constructor(private readonly perguntasService: PerguntasService) {}

  @Get()
  listar(
    @Query() query: PerguntasQuery,
    @EscopoAtual() escopo: Escopo,
  ) {
    return this.perguntasService.listar(query, escopo);
  }

  @Post()
  criar(@Body() body: unknown) {
    return this.perguntasService.criar(body);
  }

  @Get(':id')
  buscar(
    @Param('id', ParseUUIDPipe) id: string,
    @EscopoAtual() escopo: Escopo,
  ) {
    return this.perguntasService.buscar(id, escopo);
  }

  @Patch(':id')
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.perguntasService.atualizar(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remover(@Param('id', ParseUUIDPipe) id: string) {
    return this.perguntasService.remover(id);
  }

  @Get(':id/alternativas')
  listarAlternativas(
    @Param('id', ParseUUIDPipe) id: string,
    @EscopoAtual() escopo: Escopo,
  ) {
    return this.perguntasService.listarAlternativas(id, escopo);
  }

  @Post(':id/alternativas')
  criarAlternativa(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.perguntasService.criarAlternativa(id, body);
  }
}
