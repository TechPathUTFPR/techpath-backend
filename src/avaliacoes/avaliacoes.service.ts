import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Escopo, UsuarioAutenticado } from '../auth/perfil.js';
import {
  exigirAlgumCampo,
  semUndefined,
  Validador,
} from '../common/validation.js';
import {
  lerPaginacao,
  montarPagina,
  PaginaQuery,
} from '../common/pagination.js';
import {
  createProfileRanking,
  type ProfileRanking,
} from '../ranking/profile-ranking.js';
import {
  SCORING_AREAS,
  type ScoringAnswer,
  type ScoringArea,
} from '../scoring/scoring.engine.js';
import { QUESTIONNAIRE_V1_RESPONSE_OPTIONS } from '../questionnaire/questionnaire-v1.criteria.js';
import {
  ProfilePdfService,
  type ProfileReportData,
} from '../reports/profile-pdf.service.js';

/** Quantidade de perguntas por área em cada avaliação (v1). */
export const PERGUNTAS_POR_AREA = 5;
const arredondar = (n: number) => Math.round(n * 100) / 100;

export interface AvaliacoesQuery extends PaginaQuery {
  usuarioId?: string;
}

@Injectable()
export class AvaliacoesService {
  private readonly pdfService = new ProfilePdfService();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Monta o questionário: para cada área ativa com pelo menos 5 perguntas ativas
   * (RN13) usa as 5 primeiras (por ordem). As perguntas das áreas são
   * intercaladas para o usuário não responder uma área inteira de uma vez.
   * Não revela área nem peso das perguntas (o cálculo é só no backend).
   */
  async questionario() {
    const areas = await this.prisma.area.findMany({
      where: { ativa: true, codigo: { in: [...SCORING_AREAS] } },
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
      include: {
        perguntas: {
          where: { ativa: true },
          orderBy: [{ ordem: 'asc' }, { codigo: 'asc' }],
          take: PERGUNTAS_POR_AREA,
          include: {
            alternativas: {
              where: { valor: { not: null } },
              orderBy: { valor: 'asc' },
            },
          },
        },
      },
    });

    const elegiveis = areas.filter((a) => a.perguntas.length === PERGUNTAS_POR_AREA);
    if (elegiveis.length !== SCORING_AREAS.length) {
      throw new ConflictException(
        'Questionário indisponível: cada área precisa estar ativa e ter 5 perguntas ativas.',
      );
    }

    const perguntas: {
      id: string;
      ordem: number;
      enunciado: string;
      alternativas: { id: string; texto: string; valor: number }[];
    }[] = [];
    for (let i = 0; i < PERGUNTAS_POR_AREA; i += 1) {
      for (const area of elegiveis) {
        const p = area.perguntas[i];
        perguntas.push({
          id: p.id,
          ordem: perguntas.length + 1,
          enunciado: p.enunciado,
          alternativas: p.alternativas.map((a) => ({
            id: a.id,
            texto: a.texto,
            valor: a.valor!,
          })),
        });
      }
    }

    return {
      versao: 1,
      total: perguntas.length,
      escala: QUESTIONNAIRE_V1_RESPONSE_OPTIONS.map((o) => ({
        valor: o.value,
        rotulo: o.label,
      })),
      perguntas,
    };
  }

  async listar(query: AvaliacoesQuery, escopo: Escopo) {
    const paginacao = lerPaginacao(query);

    // O escopo vem do middleware: quem não é ADMIN só vê as próprias.
    // Sem restrição (ADMIN), é possível filtrar por ?usuarioId=.
    const usuarioId = escopo.restringirAoUsuarioId ?? query.usuarioId;
    const where = usuarioId ? { usuarioId } : {};

    const [data, total] = await this.prisma.$transaction([
      this.prisma.avaliacao.findMany({
        where,
        orderBy: { iniciadaEm: 'desc' },
        skip: paginacao.skip,
        take: paginacao.take,
        include: {
          areaResultado: { select: { id: true, codigo: true, nome: true } },
          resultadosArea: {
            orderBy: { percentual: 'desc' },
            take: 1,
            select: { percentual: true },
          },
        },
      }),
      this.prisma.avaliacao.count({ where }),
    ]);
    const itens = data.map(({ resultadosArea, ...avaliacao }) => ({
      ...avaliacao,
      percentualPrincipal: resultadosArea[0]?.percentual ?? null,
    }));
    return montarPagina(itens, total, paginacao);
  }

  /** Inicia uma avaliação para o usuário autenticado (ADMIN pode indicar outro usuário). */
  async criar(body: unknown, solicitante: UsuarioAutenticado) {
    const v = new Validador(body);
    // O middleware já impediu que um não-ADMIN informe outro usuário.
    const usuarioIdInformado = v.uuid('usuarioId', false);
    v.lancarSeInvalido();

    const usuarioId = usuarioIdInformado ?? solicitante.id;
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
    });
    if (!usuario) throw new BadRequestException('usuarioId não existe.');

    return this.prisma.avaliacao.create({ data: { usuarioId } });
  }

  async buscar(id: string) {
    await this.exigirExistente(id);
    return this.prisma.avaliacao.findUnique({
      where: { id },
      include: {
        areaResultado: true,
        _count: { select: { respostas: true } },
      },
    });
  }

  /** Correção administrativa dos campos da avaliação (somente ADMIN, ver controller). */
  async atualizar(id: string, body: unknown) {
    const v = new Validador(body);
    const concluidaEm = v.data('concluidaEm');
    const areaResultadoId = v.uuidOuNulo('areaResultadoId');
    v.lancarSeInvalido();

    const dados = semUndefined({ concluidaEm, areaResultadoId });
    exigirAlgumCampo(dados);

    if (areaResultadoId) {
      const area = await this.prisma.area.findUnique({
        where: { id: areaResultadoId },
      });
      if (!area) throw new BadRequestException('areaResultadoId não existe.');
    }

    return this.prisma.avaliacao.update({ where: { id }, data: dados });
  }

  async remover(id: string) {
    await this.exigirExistente(id);
    await this.prisma.avaliacao.delete({ where: { id } });
  }

  // ---------------------------------------------------------------
  // Resultados (tabela resultado_area)
  // ---------------------------------------------------------------

  /**
   * Calcula (ou recalcula) o resultado com o motor de pontuação do questionário
   * v1 (src/scoring): 30 respostas (5 por área, valores 0 a 4) viram o ranking
   * de afinidade. Grava o ranking em resultado_area e conclui a avaliação.
   */
  async calcularResultado(id: string) {
    await this.exigirExistente(id);

    const { ranking, areaIdPorCodigo } = await this.perfilDaAvaliacao(id);

    await this.prisma.$transaction([
      this.prisma.resultadoArea.deleteMany({ where: { avaliacaoId: id } }),
      this.prisma.resultadoArea.createMany({
        data: ranking.areas.map((item) => ({
          avaliacaoId: id,
          areaId: areaIdPorCodigo.get(item.area)!,
          pontuacao: item.points,
          percentual: arredondar(item.percentage),
        })),
      }),
      this.prisma.avaliacao.update({
        where: { id },
        data: {
          concluidaEm: new Date(),
          areaResultadoId: areaIdPorCodigo.get(ranking.primaryAreas[0]) ?? null,
        },
      }),
    ]);

    return this.lerResultado(id);
  }

  /** Dados para o relatório em PDF (RN: só avaliações concluídas). */
  async gerarRelatorioPdf(id: string): Promise<Buffer> {
    const avaliacao = await this.exigirExistente(id);
    if (!avaliacao.concluidaEm) {
      throw new ConflictException('A avaliação ainda não foi concluída.');
    }
    const { ranking } = await this.perfilDaAvaliacao(id);
    const dados: ProfileReportData = {
      areas: ranking.areas.map((a) => ({
        position: a.position,
        code: a.area,
        name: a.name,
        percentage: arredondar(a.percentage),
        description: a.description,
        justification: a.justification,
      })),
      primaryAreas: ranking.primaryAreas,
      perfilHibrido: ranking.perfilHibrido,
      perfilEmDescoberta: ranking.perfilEmDescoberta,
      respostasUniformes: ranking.respostasUniformes,
      justification: ranking.justification,
    };
    return this.pdfService.generate(dados);
  }

  /** Lê as respostas da avaliação e calcula o perfil (valida a completude). */
  private async perfilDaAvaliacao(id: string): Promise<{
    ranking: ProfileRanking;
    areaIdPorCodigo: Map<string, string>;
  }> {
    const [respostas, areas] = await Promise.all([
      this.prisma.resposta.findMany({
        where: { avaliacaoId: id },
        include: {
          alternativa: { select: { valor: true } },
          pergunta: { select: { area: { select: { codigo: true } } } },
        },
      }),
      this.prisma.area.findMany({ where: { codigo: { not: null } } }),
    ]);

    const respostasPontuaveis: ScoringAnswer[] = [];
    for (const r of respostas) {
      const codigo = r.pergunta.area?.codigo as ScoringArea | undefined;
      const valor = r.alternativa.valor;
      if (!codigo || valor === null) {
        throw new ConflictException(
          'Há respostas ligadas a perguntas/alternativas sem área ou valor da escala.',
        );
      }
      respostasPontuaveis.push({ area: codigo, value: valor });
    }

    try {
      return {
        ranking: createProfileRanking(respostasPontuaveis),
        areaIdPorCodigo: new Map(areas.map((a) => [a.codigo!, a.id])),
      };
    } catch (erro) {
      if (erro instanceof RangeError) {
        throw new ConflictException(
          `Responda todas as perguntas antes de calcular o resultado. ${erro.message}`,
        );
      }
      throw erro;
    }
  }

  async buscarResultado(id: string) {
    await this.exigirExistente(id);
    return this.lerResultado(id);
  }

  /** Apaga o resultado e reabre a avaliação para novas respostas. */
  async removerResultado(id: string) {
    await this.exigirExistente(id);
    await this.prisma.$transaction([
      this.prisma.resultadoArea.deleteMany({ where: { avaliacaoId: id } }),
      this.prisma.avaliacao.update({
        where: { id },
        data: { concluidaEm: null, areaResultadoId: null },
      }),
    ]);
  }

  // ---------------------------------------------------------------
  // Auxiliares (também usados pelo RespostasService)
  // ---------------------------------------------------------------

  /**
   * Garante que a avaliação existe (404 caso contrário). Quem pode acessá-la
   * é decidido pelo AutorizacaoMiddleware, antes de chegar aqui.
   */
  async exigirExistente(id: string) {
    const avaliacao = await this.prisma.avaliacao.findUnique({ where: { id } });
    if (!avaliacao) throw new NotFoundException('Avaliação não encontrada.');
    return avaliacao;
  }

  private async lerResultado(id: string) {
    const avaliacao = await this.prisma.avaliacao.findUnique({
      where: { id },
      include: { areaResultado: true },
    });
    const base = {
      avaliacaoId: id,
      concluidaEm: avaliacao?.concluidaEm ?? null,
      areaResultado: avaliacao?.areaResultado ?? null,
    };
    if (!avaliacao?.concluidaEm) {
      return {
        ...base,
        perfilHibrido: false,
        perfilEmDescoberta: false,
        respostasUniformes: false,
        justificativa: null,
        areasPrincipais: [],
        ranking: [],
      };
    }

    const { ranking, areaIdPorCodigo } = await this.perfilDaAvaliacao(id);
    return {
      ...base,
      perfilHibrido: ranking.perfilHibrido,
      perfilEmDescoberta: ranking.perfilEmDescoberta,
      respostasUniformes: ranking.respostasUniformes,
      justificativa: ranking.justification,
      areasPrincipais: ranking.areas
        .filter((a) => ranking.primaryAreas.includes(a.area))
        .map((a) => ({ codigo: a.area, nome: a.name })),
      ranking: ranking.areas.map((a) => ({
        posicao: a.position,
        areaId: areaIdPorCodigo.get(a.area)!,
        codigo: a.area,
        nome: a.name,
        descricao: a.description,
        pontuacao: a.points,
        pontuacaoMaxima: a.maximumPoints,
        percentual: arredondar(a.percentage),
        principal: ranking.primaryAreas.includes(a.area),
        justificativa: a.justification,
      })),
    };
  }
}
