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
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  EscopoAtual,
  UsuarioAtual,
} from '../auth/decorators/current-user.decorator.js';
import type { Escopo, UsuarioAutenticado } from '../auth/perfil.js';
import { AvaliacoesService } from './avaliacoes.service.js';
import type { AvaliacoesQuery } from './avaliacoes.service.js';
import { RespostasService } from './respostas.service.js';

/** Permissões: ver middleware/regras-acesso.ts (EDITOR não acessa avaliações). */
@Controller('avaliacoes')
export class AvaliacoesController {
  constructor(
    private readonly avaliacoesService: AvaliacoesService,
    private readonly respostasService: RespostasService,
  ) {}

  /** Perguntas do questionário v1 (30 afirmações, escala de 0 a 4). Declarada antes de ':id'. */
  @Get('questionario')
  questionario() {
    return this.avaliacoesService.questionario();
  }

  @Get()
  listar(@Query() query: AvaliacoesQuery, @EscopoAtual() escopo: Escopo) {
    return this.avaliacoesService.listar(query, escopo);
  }

  @Post()
  criar(@Body() body: unknown, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.avaliacoesService.criar(body, usuario);
  }

  @Get(':id')
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.avaliacoesService.buscar(id);
  }

  @Patch(':id')
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.avaliacoesService.atualizar(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remover(@Param('id', ParseUUIDPipe) id: string) {
    return this.avaliacoesService.remover(id);
  }

  /** Relatório do perfil em PDF (A4, uma página). Só para avaliação concluída. */
  @Get(':id/relatorio')
  async relatorio(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const pdf = await this.avaliacoesService.gerarRelatorioPdf(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="techpath-perfil.pdf"',
    });
    return new StreamableFile(pdf);
  }

  // --- Respostas da avaliação (1:N) ---

  @Get(':id/respostas')
  listarRespostas(@Param('id', ParseUUIDPipe) id: string) {
    return this.respostasService.listar(id);
  }

  /** Salva várias respostas de uma vez (cria as novas e troca as existentes). */
  @Put(':id/respostas')
  salvarRespostas(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.respostasService.salvarLote(id, body);
  }

  @Post(':id/respostas')
  criarResposta(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.respostasService.criar(id, body);
  }

  // --- Resultados da avaliação (1:N, tabela resultado_area) ---

  @Post(':id/resultados')
  calcularResultado(@Param('id', ParseUUIDPipe) id: string) {
    return this.avaliacoesService.calcularResultado(id);
  }

  /** Update de resultado_area: recalcula o ranking com as respostas atuais. */
  @Put(':id/resultados')
  recalcularResultado(@Param('id', ParseUUIDPipe) id: string) {
    return this.avaliacoesService.calcularResultado(id);
  }

  @Get(':id/resultados')
  buscarResultado(@Param('id', ParseUUIDPipe) id: string) {
    return this.avaliacoesService.buscarResultado(id);
  }

  @Delete(':id/resultados')
  @HttpCode(HttpStatus.NO_CONTENT)
  removerResultado(@Param('id', ParseUUIDPipe) id: string) {
    return this.avaliacoesService.removerResultado(id);
  }
}
