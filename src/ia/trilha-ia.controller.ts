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
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { type AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard.js';
import { TrilhaIaService } from './trilha-ia.service.js';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

/** Trilha de estudos personalizada por IA (Gemini) para uma avaliação concluída. */
@Controller('avaliacoes/:id/trilha-ia')
@UseGuards(UserJwtGuard)
export class TrilhaIaController {
  constructor(private readonly trilhaIa: TrilhaIaService) {}

  @Get()
  buscar(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    return this.trilhaIa.buscar(user.sub, id);
  }

  /** Body opcional: { objetivo?: string, horasPorSemana?: number, nivel?: 'iniciante'|'intermediario'|'avancado' } */
  @Post()
  @HttpCode(HttpStatus.OK)
  gerar(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string, @Body() body: unknown) {
    return this.trilhaIa.gerar(user.sub, id, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async excluir(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    await this.trilhaIa.excluir(user.sub, id);
  }
}
