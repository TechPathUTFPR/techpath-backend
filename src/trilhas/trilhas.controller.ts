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
import { TrilhasService } from './trilhas.service.js';
import type { TrilhasQuery } from './trilhas.service.js';

@Controller('trilhas')
export class TrilhasController {
  constructor(private readonly trilhasService: TrilhasService) {}

  @Get()
  listar(@Query() query: TrilhasQuery) {
    return this.trilhasService.listar(query);
  }

  @Post()
  criar(@Body() body: unknown) {
    return this.trilhasService.criar(body);
  }

  @Get(':id')
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.trilhasService.buscar(id);
  }

  @Patch(':id')
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.trilhasService.atualizar(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remover(@Param('id', ParseUUIDPipe) id: string) {
    return this.trilhasService.remover(id);
  }
}
