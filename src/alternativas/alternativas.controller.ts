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
  Put,
  Query,
} from '@nestjs/common';
import { AlternativasService } from './alternativas.service.js';
import type { AlternativasQuery } from './alternativas.service.js';

/**
 * A criação de alternativas é feita pela pergunta (POST /perguntas/:id/alternativas),
 * porque uma alternativa não existe sem a pergunta a que pertence.
 */
@Controller('alternativas')
export class AlternativasController {
  constructor(private readonly alternativasService: AlternativasService) {}

  @Get()
  listar(@Query() query: AlternativasQuery) {
    return this.alternativasService.listar(query);
  }

  @Get(':id')
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.alternativasService.buscar(id);
  }

  @Patch(':id')
  atualizar(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.alternativasService.atualizar(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remover(@Param('id', ParseUUIDPipe) id: string) {
    return this.alternativasService.remover(id);
  }

  @Get(':id/pesos')
  listarPesos(@Param('id', ParseUUIDPipe) id: string) {
    return this.alternativasService.listarPesos(id);
  }

  @Put(':id/pesos/:areaId')
  definirPeso(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('areaId', ParseUUIDPipe) areaId: string,
    @Body() body: unknown,
  ) {
    return this.alternativasService.definirPeso(id, areaId, body);
  }

  @Delete(':id/pesos/:areaId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removerPeso(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('areaId', ParseUUIDPipe) areaId: string,
  ) {
    return this.alternativasService.removerPeso(id, areaId);
  }
}
