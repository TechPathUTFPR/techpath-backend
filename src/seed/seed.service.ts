import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  QUESTIONNAIRE_V1_AREA_DETAILS,
  QUESTIONNAIRE_V1_QUESTIONS,
  QUESTIONNAIRE_V1_RESPONSE_OPTIONS,
} from '../questionnaire/questionnaire-v1.criteria.js';
import { TRILHAS_V1_SEED } from './trilhas.seed.js';

/**
 * Prepara o banco na inicialização:
 *  1. garante o usuário ADMIN (ADMIN_EMAIL / ADMIN_PASSWORD do .env);
 *  2. se não houver nenhuma área cadastrada, carrega o catálogo inicial
 *     (6 áreas, 30 perguntas v1, alternativas da escala 0-4, pesos e trilhas).
 *     Desative com SEED_CATALOGO=false.
 */
@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.garantirAdmin();
    await this.garantirEditor();
    if (process.env.SEED_CATALOGO !== 'false') {
      await this.carregarCatalogo();
      await this.carregarTrilhas();
    }
  }

  private async garantirAdmin() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const senha = process.env.ADMIN_PASSWORD;

    if (!email || !senha) {
      this.logger.warn(
        'ADMIN_EMAIL/ADMIN_PASSWORD não definidos: nenhum ADMIN foi criado.',
      );
      return;
    }

    const existente = await this.prisma.usuario.findUnique({
      where: { email },
    });

    if (existente) {
      if (existente.perfil !== 'ADMIN') {
        await this.prisma.usuario.update({
          where: { id: existente.id },
          data: { perfil: 'ADMIN' },
        });
      }
      return;
    }

    await this.prisma.usuario.create({
      data: {
        nome: 'Administrador',
        email,
        senhaHash: await bcrypt.hash(senha, 10),
        perfil: 'ADMIN',
      },
    });
    this.logger.log(`Usuário ADMIN criado (${email}).`);
  }

  /**
   * Opcional: cria um EDITOR (gestor do catálogo) para demonstração, a partir de
   * EDITOR_EMAIL / EDITOR_PASSWORD. Se o e-mail já existir, nada é alterado.
   */
  private async garantirEditor() {
    const email = process.env.EDITOR_EMAIL?.trim().toLowerCase();
    const senha = process.env.EDITOR_PASSWORD;
    if (!email || !senha) return;

    const existente = await this.prisma.usuario.findUnique({ where: { email } });
    if (existente) return;

    await this.prisma.usuario.create({
      data: {
        nome: 'Editor',
        email,
        senhaHash: await bcrypt.hash(senha, 10),
        perfil: 'EDITOR',
      },
    });
    this.logger.log(`Usuário EDITOR criado (${email}).`);
  }

  /**
   * Carrega o questionário v1 (fonte: catálogo da fábrica em
   * src/questionnaire/questionnaire-v1.criteria.ts): 6 áreas, 30 perguntas
   * (5 por área) e, para cada pergunta, as 5 alternativas da escala 0 a 4.
   * Cada alternativa ganha um peso (tabela N:N alternativa_peso) para a área
   * da própria pergunta, igual ao valor da alternativa.
   */
  private async carregarCatalogo() {
    if ((await this.prisma.area.count()) > 0) return;

    const areaIdPorCodigo = new Map<string, string>();
    for (const [indice, area] of QUESTIONNAIRE_V1_AREA_DETAILS.entries()) {
      const criada = await this.prisma.area.create({
        data: {
          codigo: area.code,
          nome: area.name,
          descricao: area.description,
          ordem: indice + 1,
        },
      });
      areaIdPorCodigo.set(area.code, criada.id);
    }

    for (const [indice, pergunta] of QUESTIONNAIRE_V1_QUESTIONS.entries()) {
      const areaId = areaIdPorCodigo.get(pergunta.area)!;
      await this.prisma.pergunta.create({
        data: {
          codigo: pergunta.code,
          enunciado: pergunta.prompt,
          ordem: indice + 1,
          peso: pergunta.weight,
          areaId,
          alternativas: {
            create: QUESTIONNAIRE_V1_RESPONSE_OPTIONS.map((opcao) => ({
              texto: opcao.label,
              valor: opcao.value,
              pesos: { create: [{ areaId, peso: opcao.value }] },
            })),
          },
        },
      });
    }

    this.logger.log(
      `Questionário v1 carregado: ${areaIdPorCodigo.size} áreas e ${QUESTIONNAIRE_V1_QUESTIONS.length} perguntas.`,
    );
  }

  /**
   * Cria as trilhas de estudo (etapas ordenadas) de cada área. Só roda se ainda
   * não existir nenhuma etapa (não duplica nem sobrescreve o que o
   * ADMIN/EDITOR cadastrou).
   */
  private async carregarTrilhas() {
    if ((await this.prisma.trilhaConteudo.count()) > 0) return;

    const areas = await this.prisma.area.findMany({
      where: { codigo: { not: null } },
    });
    const areaIdPorCodigo = new Map(areas.map((a) => [a.codigo!, a.id]));

    const dados = TRILHAS_V1_SEED.filter((t) =>
      areaIdPorCodigo.has(t.area),
    ).flatMap((t) =>
      t.etapas.map((etapa) => ({ areaId: areaIdPorCodigo.get(t.area)!, ...etapa })),
    );
    if (dados.length === 0) return;

    await this.prisma.trilhaConteudo.createMany({ data: dados });
    this.logger.log(`Etapas de trilha carregadas: ${dados.length}.`);
  }
}
