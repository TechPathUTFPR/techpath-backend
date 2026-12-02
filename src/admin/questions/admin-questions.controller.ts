import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AdminQuestionsService } from './admin-questions.service.js';
import { CreateQuestionDto } from './dto/create-question.dto.js';
import { UpdateQuestionDto } from './dto/update-question.dto.js';

/**
 * Gestão das perguntas do questionário (ADMIN e EDITOR; a permissão é
 * verificada pelo middleware de autorização, ver middleware/regras-acesso.ts).
 * Não existe DELETE de propósito: perguntas são desativadas (RN12).
 */
@Controller('admin/perguntas')
export class AdminQuestionsController {
  constructor(private readonly questionsService: AdminQuestionsService) {}

  /** Lista todas (ativas e inativas). Filtros: ?areaCodigo=DEV&ativa=true */
  @Get()
  list(
    @Query('areaCodigo') areaCodigo?: string,
    @Query('ativa') ativa?: string,
  ) {
    return this.questionsService.list({ areaCodigo, ativa });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.questionsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateQuestionDto) {
    return this.questionsService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateQuestionDto) {
    return this.questionsService.update(id, dto);
  }
}
