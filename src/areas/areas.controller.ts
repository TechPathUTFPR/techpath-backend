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
import type { PaginaQuery } from '../common/pagination.js';
import { AreasService } from './areas.service.js';

@Controller('areas')
export class AreasController {
  constructor(private readonly areasService: AreasService) {}

  @Get()
  listar(@Query() query: PaginaQuery) {
    return this.areasService.listar(query);
  }

  @Post()
  criar(@Body() body: unknown) {
    return this.areasService.criar(body);
  }

  @Get(':id')
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.areasService.buscar(id);
  }

  @Patch(':id')
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.areasService.atualizar(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remover(@Param('id', ParseUUIDPipe) id: string) {
    return this.areasService.remover(id);
  }

  @Get(':id/trilhas')
  listarTrilhas(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginaQuery,
  ) {
    return this.areasService.listarTrilhas(id, query);
  }
}
