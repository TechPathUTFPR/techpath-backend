import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { UsuarioAtual } from '../auth/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../auth/perfil.js';
import { MinhasTrilhasService } from './minhas-trilhas.service.js';

/** Permissões: ver middleware/regras-acesso.ts (qualquer perfil autenticado, só os próprios dados). */
@Controller()
export class MinhasTrilhasController {
  constructor(private readonly service: MinhasTrilhasService) {}

  /** Lista as trilhas com progresso. ?filtro=todos|favoritos|recentes */
  @Get('minhas-trilhas')
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query('filtro') filtro?: string,
  ) {
    return this.service.listar(usuario.id, filtro);
  }

  @Get('minhas-trilhas/:areaId')
  buscar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('areaId', ParseUUIDPipe) areaId: string,
  ) {
    return this.service.buscar(usuario.id, areaId);
  }

  @Put('minhas-trilhas/:areaId/favorita')
  favoritar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('areaId', ParseUUIDPipe) areaId: string,
  ) {
    return this.service.favoritar(usuario.id, areaId);
  }

  @Delete('minhas-trilhas/:areaId/favorita')
  desfavoritar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('areaId', ParseUUIDPipe) areaId: string,
  ) {
    return this.service.desfavoritar(usuario.id, areaId);
  }

  /** Marca a etapa como concluída. */
  @Put('trilhas/:id/progresso')
  concluir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.concluirEtapa(usuario.id, id);
  }

  /** Desfaz a conclusão da etapa. */
  @Delete('trilhas/:id/progresso')
  desfazer(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.desfazerEtapa(usuario.id, id);
  }
}
