import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { type AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard.js';
import { AvaliacoesService, type SalvarRespostasDto } from './avaliacoes.service.js';

/** 404 (e não 400) para id malformado: não revela se a avaliação existe. */
const uuid = new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

@Controller()
@UseGuards(UserJwtGuard) // RN01: só usuários autenticados
export class AvaliacoesController {
  constructor(private readonly avaliacoes: AvaliacoesService) {}

  @Get('questionario/opcoes')
  opcoes() {
    return this.avaliacoes.listarOpcoes();
  }

  /** 201 quando cria, 200 quando retoma a que já estava em andamento. */
  @Post('avaliacoes')
  async iniciar(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) res: Response) {
    const { criada, avaliacao } = await this.avaliacoes.iniciar(user.sub);
    res.status(criada ? HttpStatus.CREATED : HttpStatus.OK);
    return avaliacao;
  }

  @Get('avaliacoes')
  historico(@CurrentUser() user: AuthenticatedUser) {
    return this.avaliacoes.historico(user.sub);
  }

  /** Avaliação em andamento (ou `null`), para oferecer "Continuar questionário". */
  @Get('avaliacoes/em-andamento')
  async emAndamento(@CurrentUser() user: AuthenticatedUser) {
    return { avaliacao: await this.avaliacoes.emAndamento(user.sub) };
  }

  @Get('avaliacoes/:id')
  buscar(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    return this.avaliacoes.buscar(user.sub, id);
  }

  @Put('avaliacoes/:id/respostas')
  salvar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', uuid) id: string,
    @Body() body: SalvarRespostasDto,
  ) {
    return this.avaliacoes.salvarRespostas(user.sub, id, body);
  }

  @Post('avaliacoes/:id/finalizar')
  @HttpCode(HttpStatus.OK)
  finalizar(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    return this.avaliacoes.finalizar(user.sub, id);
  }

  @Get('avaliacoes/:id/resultado')
  resultado(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    return this.avaliacoes.resultado(user.sub, id);
  }

  @Delete('avaliacoes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async excluir(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    await this.avaliacoes.excluir(user.sub, id);
  }
}
