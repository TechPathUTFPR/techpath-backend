import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  calculateProfile,
  type ScoringAnswer,
  type ScoringArea,
} from '../scoring/scoring.engine.js';
import { eligibleQuestions, shuffle } from './shuffle.js';

export interface SalvarRespostasDto {
  respostas?: { perguntaId?: unknown; opcaoId?: unknown }[];
}

export interface AvaliacaoView {
  id: string;
  status: 'EM_ANDAMENTO' | 'CONCLUIDA';
  iniciadaEm: Date;
  concluidaEm: Date | null;
  total: number;
  respondidas: number;
  /** RN05/CT15: sem área nem peso. */
  perguntas: { id: number; ordem: number; enunciado: string; opcaoId: number | null }[];
}

export interface RankingItem {
  posicao: number;
  codigo: string;
  nome: string;
  descricao: string;
  pontos: number;
  pontosMax: number;
  percentual: number;
  principal: boolean;
  justificativa: string;
}

export interface ResultadoView {
  avaliacaoId: string;
  concluidaEm: Date;
  perfilHibrido: boolean;
  perfilEmDescoberta: boolean;
  respostasUniformes: boolean;
  areaPrincipal: { codigo: string; nome: string } | null;
  areasPrincipais: { codigo: string; nome: string }[];
  ranking: RankingItem[];
}

export interface HistoricoItem {
  id: string;
  concluidaEm: Date;
  perfilHibrido: boolean;
  areasPrincipais: { codigo: string; nome: string; percentual: number }[];
}

const DISCOVERY_THRESHOLD = 40;

/**
 * Regras do questionário (RN01–RN14) sobre o PostgreSQL. O cálculo usa o motor
 * de scoring do time (src/scoring/scoring.engine.ts) — RN10: só no backend.
 */
@Injectable()
export class AvaliacoesService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /questionario/opcoes — a escala, sem o valor (RN05). */
  async listarOpcoes() {
    return this.prisma.opcaoResposta.findMany({
      orderBy: { ordem: 'asc' },
      select: { id: true, rotulo: true, ordem: true },
    });
  }

  /** POST /avaliacoes — inicia ou retoma a avaliação em andamento (RN07). */
  async iniciar(usuarioId: string): Promise<{ criada: boolean; avaliacao: AvaliacaoView }> {
    const existente = await this.prisma.avaliacao.findFirst({
      where: { usuarioId, status: 'EM_ANDAMENTO' },
      select: { id: true },
    });
    if (existente) {
      return { criada: false, avaliacao: await this.buscar(usuarioId, existente.id) };
    }

    const todas = await this.prisma.pergunta.findMany({
      include: { area: true },
      orderBy: { id: 'asc' },
    });
    const elegiveis = eligibleQuestions(todas);
    if (elegiveis.length === 0) {
      throw new ConflictException('Não há perguntas ativas para iniciar o questionário.');
    }
    const ordem = shuffle(elegiveis); // RN04: sorteada uma vez e gravada

    try {
      const criada = await this.prisma.avaliacao.create({
        data: {
          usuarioId,
          perguntas: {
            create: ordem.map((p, i) => ({ perguntaId: p.id, ordem: i + 1 })),
          },
        },
        select: { id: true },
      });
      return { criada: true, avaliacao: await this.buscar(usuarioId, criada.id) };
    } catch (error) {
      // Corrida: outra requisição criou a avaliação ao mesmo tempo (índice parcial).
      if (isUniqueViolation(error)) {
        const atual = await this.prisma.avaliacao.findFirst({
          where: { usuarioId, status: 'EM_ANDAMENTO' },
          select: { id: true },
        });
        if (atual) return { criada: false, avaliacao: await this.buscar(usuarioId, atual.id) };
      }
      throw error;
    }
  }

  /** Avaliação em andamento do usuário (para o botão "Continuar"), ou null. */
  async emAndamento(usuarioId: string): Promise<AvaliacaoView | null> {
    const atual = await this.prisma.avaliacao.findFirst({
      where: { usuarioId, status: 'EM_ANDAMENTO' },
      select: { id: true },
    });
    return atual ? this.buscar(usuarioId, atual.id) : null;
  }

  /** GET /avaliacoes/:id — perguntas na ordem da avaliação + respostas dadas. */
  async buscar(usuarioId: string, id: string): Promise<AvaliacaoView> {
    const avaliacao = await this.prisma.avaliacao.findFirst({
      where: { id, usuarioId },
      include: {
        perguntas: { orderBy: { ordem: 'asc' }, include: { pergunta: true } },
        respostas: { select: { perguntaId: true, opcaoId: true } },
      },
    });
    if (!avaliacao) throw new NotFoundException('Avaliação não encontrada.');

    const respostaPorPergunta = new Map(
      avaliacao.respostas.map((r) => [r.perguntaId, r.opcaoId]),
    );

    return {
      id: avaliacao.id,
      status: avaliacao.status,
      iniciadaEm: avaliacao.iniciadaEm,
      concluidaEm: avaliacao.concluidaEm,
      total: avaliacao.perguntas.length,
      respondidas: avaliacao.perguntas.filter((ap) => respostaPorPergunta.has(ap.perguntaId))
        .length,
      perguntas: avaliacao.perguntas.map((ap) => ({
        id: ap.perguntaId,
        ordem: ap.ordem,
        enunciado: ap.pergunta.enunciado,
        opcaoId: respostaPorPergunta.get(ap.perguntaId) ?? null,
      })),
    };
  }

  /** PUT /avaliacoes/:id/respostas — upsert por pergunta (RN03, RN06, RN11). */
  async salvarRespostas(usuarioId: string, id: string, dto: SalvarRespostasDto) {
    const avaliacao = await this.prisma.avaliacao.findFirst({
      where: { id, usuarioId },
      include: { perguntas: { include: { pergunta: true } } },
    });
    if (!avaliacao) throw new NotFoundException('Avaliação não encontrada.');
    if (avaliacao.status === 'CONCLUIDA') {
      throw new ConflictException('A avaliação já foi concluída e não pode ser alterada.');
    }

    const respostas = Array.isArray(dto?.respostas) ? dto.respostas : null;
    if (!respostas || respostas.length === 0) {
      throw new BadRequestException('Envie ao menos uma resposta em "respostas".');
    }

    const perguntaPorId = new Map(avaliacao.perguntas.map((ap) => [ap.perguntaId, ap.pergunta]));
    const opcoes = await this.prisma.opcaoResposta.findMany();
    const opcaoPorId = new Map(opcoes.map((o) => [o.id, o]));

    const validas = respostas.map((r) => {
      const perguntaId = Number(r?.perguntaId);
      const opcaoId = Number(r?.opcaoId);
      const pergunta = perguntaPorId.get(perguntaId);
      if (!pergunta) {
        throw new BadRequestException(`A pergunta ${String(r?.perguntaId)} não pertence a esta avaliação.`);
      }
      const opcao = opcaoPorId.get(opcaoId);
      if (!opcao) throw new BadRequestException(`Opção de resposta inexistente: ${String(r?.opcaoId)}.`);
      return { pergunta, opcao };
    });

    await this.prisma.$transaction(
      validas.map(({ pergunta, opcao }) =>
        this.prisma.resposta.upsert({
          where: { avaliacaoId_perguntaId: { avaliacaoId: id, perguntaId: pergunta.id } },
          update: { opcaoId: opcao.id, valor: opcao.valor, peso: pergunta.peso, areaId: pergunta.areaId },
          create: {
            avaliacaoId: id,
            perguntaId: pergunta.id,
            opcaoId: opcao.id,
            valor: opcao.valor,
            peso: pergunta.peso,
            areaId: pergunta.areaId,
          },
        }),
      ),
    );

    const respondidas = await this.prisma.resposta.count({ where: { avaliacaoId: id } });
    return { respondidas, total: avaliacao.perguntas.length };
  }

  /** POST /avaliacoes/:id/finalizar — valida 100% (RN02), calcula e grava. */
  async finalizar(usuarioId: string, id: string): Promise<ResultadoView> {
    const avaliacao = await this.prisma.avaliacao.findFirst({
      where: { id, usuarioId },
      include: { perguntas: true, respostas: { include: { area: true } } },
    });
    if (!avaliacao) throw new NotFoundException('Avaliação não encontrada.');
    if (avaliacao.status === 'CONCLUIDA') {
      throw new ConflictException('A avaliação já foi concluída.');
    }

    const faltam = avaliacao.perguntas.length - avaliacao.respostas.length;
    if (faltam > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: `Falta${faltam > 1 ? 'm' : ''} ${faltam} resposta${faltam > 1 ? 's' : ''} para finalizar.`,
        faltam,
      });
    }

    const answers: ScoringAnswer[] = avaliacao.respostas.map((r) => ({
      area: r.area.codigo as ScoringArea,
      value: r.valor * Number(r.peso),
    }));
    const profile = calculateProfile(answers);

    const areas = await this.prisma.area.findMany();
    const areaPorCodigo = new Map(areas.map((a) => [a.codigo, a]));
    const principais = new Set(profile.primaryAreas);

    await this.prisma.$transaction([
      this.prisma.resultadoArea.createMany({
        data: profile.ranking.map((score, index) => ({
          avaliacaoId: id,
          areaId: areaPorCodigo.get(score.area)!.id,
          pontos: score.points,
          pontosMax: score.maximumPoints,
          percentual: Math.round(score.affinity * 100) / 100,
          qtdSempre: score.answersWithValueFour,
          posicao: index + 1,
          principal: principais.has(score.area),
        })),
      }),
      this.prisma.avaliacao.update({
        where: { id },
        data: {
          status: 'CONCLUIDA',
          concluidaEm: new Date(),
          perfilHibrido: profile.perfilHibrido,
          areaPrincipalId: areaPorCodigo.get(profile.primaryAreas[0])!.id,
        },
      }),
    ]);

    return this.resultado(usuarioId, id);
  }

  /** GET /avaliacoes/:id/resultado — ranking completo (nunca recalcula). */
  async resultado(usuarioId: string, id: string): Promise<ResultadoView> {
    const avaliacao = await this.prisma.avaliacao.findFirst({
      where: { id, usuarioId },
      include: {
        resultadosArea: { include: { area: true }, orderBy: { posicao: 'asc' } },
        respostas: { select: { valor: true } },
      },
    });
    if (!avaliacao) throw new NotFoundException('Avaliação não encontrada.');
    if (avaliacao.status !== 'CONCLUIDA' || !avaliacao.concluidaEm) {
      throw new ConflictException('A avaliação ainda não foi finalizada.');
    }

    const ranking: RankingItem[] = avaliacao.resultadosArea.map((r) => {
      const percentual = Number(r.percentual);
      const pontos = Number(r.pontos);
      const pontosMax = Number(r.pontosMax);
      return {
        posicao: r.posicao,
        codigo: r.area.codigo,
        nome: r.area.nome,
        descricao: r.area.descricao,
        pontos,
        pontosMax,
        percentual,
        principal: r.principal,
        justificativa: `${r.area.nome} ficou em ${r.posicao}º lugar, com ${Math.round(percentual)}% de afinidade (${pontos} de ${pontosMax} pontos).`,
      };
    });
    const principais = ranking.filter((r) => r.principal).map((r) => ({ codigo: r.codigo, nome: r.nome }));
    const valores = avaliacao.respostas.map((r) => r.valor);

    return {
      avaliacaoId: avaliacao.id,
      concluidaEm: avaliacao.concluidaEm,
      perfilHibrido: avaliacao.perfilHibrido,
      perfilEmDescoberta: ranking.every((r) => r.percentual <= DISCOVERY_THRESHOLD),
      respostasUniformes: valores.length > 0 && valores.every((v) => v === valores[0]),
      areaPrincipal: principais[0] ?? null,
      areasPrincipais: principais,
      ranking,
    };
  }

  /** GET /avaliacoes — histórico, da mais recente para a mais antiga (RN09). */
  async historico(usuarioId: string): Promise<HistoricoItem[]> {
    const avaliacoes = await this.prisma.avaliacao.findMany({
      where: { usuarioId, status: 'CONCLUIDA' },
      orderBy: { concluidaEm: 'desc' },
      include: {
        resultadosArea: { where: { principal: true }, include: { area: true }, orderBy: { posicao: 'asc' } },
      },
    });
    return avaliacoes.map((a) => ({
      id: a.id,
      concluidaEm: a.concluidaEm!,
      perfilHibrido: a.perfilHibrido,
      areasPrincipais: a.resultadosArea.map((r) => ({
        codigo: r.area.codigo,
        nome: r.area.nome,
        percentual: Number(r.percentual),
      })),
    }));
  }

  /** DELETE /avaliacoes/:id — o usuário exclui uma avaliação dele. */
  async excluir(usuarioId: string, id: string): Promise<void> {
    const { count } = await this.prisma.avaliacao.deleteMany({ where: { id, usuarioId } });
    if (count === 0) throw new NotFoundException('Avaliação não encontrada.');
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';
}
