import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  QUESTIONNAIRE_V1_AREA_DETAILS,
  QUESTIONNAIRE_V1_AREAS,
  QUESTIONNAIRE_V1_QUESTIONS,
  QUESTIONNAIRE_V1_RESPONSE_OPTIONS,
} from './questionnaire-v1.criteria.js';

/**
 * Carga inicial idempotente do questionário v1 (6 áreas, 5 opções e 30
 * perguntas), executada ao subir a API. Como o projeto usa `prisma db push`
 * (sem migrations), este seed garante que todo ambiente suba igual.
 *
 * Usa `upsert` com `update: {}`: cria o que falta e NUNCA sobrescreve o que o
 * painel administrativo já tiver alterado (texto, peso, ativa).
 */
@Injectable()
export class QuestionnaireSeedService implements OnModuleInit {
  private readonly logger = new Logger(QuestionnaireSeedService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_DB_SEED === 'true') return;
    await this.seed();
  }

  async seed(): Promise<void> {
    for (const [index, area] of QUESTIONNAIRE_V1_AREA_DETAILS.entries()) {
      await this.prisma.area.upsert({
        where: { codigo: area.code },
        update: {},
        create: {
          codigo: area.code,
          nome: area.name,
          descricao: area.description,
          ordem: QUESTIONNAIRE_V1_AREAS.indexOf(area.code) + 1 || index + 1,
        },
      });
    }

    for (const [index, option] of QUESTIONNAIRE_V1_RESPONSE_OPTIONS.entries()) {
      await this.prisma.opcaoResposta.upsert({
        where: { ordem: index + 1 },
        update: {},
        create: { ordem: index + 1, rotulo: option.label, valor: option.value },
      });
    }

    const areas = await this.prisma.area.findMany();
    const areaIdByCode = new Map(areas.map((a) => [a.codigo, a.id]));

    for (const question of QUESTIONNAIRE_V1_QUESTIONS) {
      await this.prisma.pergunta.upsert({
        where: { codigo: question.code },
        update: {},
        create: {
          codigo: question.code,
          enunciado: question.prompt,
          areaId: areaIdByCode.get(question.area)!,
          peso: question.weight,
        },
      });
    }

    // RN07: no máximo UMA avaliação EM_ANDAMENTO por usuário. O Prisma não
    // declara índice parcial no schema, então ele é criado aqui.
    await this.prisma.$executeRawUnsafe(
      `CREATE UNIQUE INDEX IF NOT EXISTS avaliacoes_uma_em_andamento
         ON avaliacoes (usuario_id) WHERE status = 'EM_ANDAMENTO'`,
    );

    this.logger.log('Questionário v1 verificado (áreas, opções e perguntas).');
  }
}
