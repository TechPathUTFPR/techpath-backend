import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Escopo } from '../auth/perfil.js';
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

export interface PerguntasQuery extends PaginaQuery {
  ativa?: string;
  comAlternativas?: string;
}

/** Peso da pergunta: número > 0 e <= 99,99 com até 2 casas decimais. */
function lerPeso(v: Validador): number | undefined {
  return v.decimal('peso');
}

@Injectable()
export class PerguntasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(query: PerguntasQuery, escopo: Escopo) {
    const paginacao = lerPaginacao(query);

    // O escopo (do middleware) restringe USUARIO a perguntas ativas;
    // ADMIN/EDITOR podem filtrar.
    const where =
      escopo.apenasAtivas
        ? { ativa: true }
        : query.ativa === undefined
          ? {}
          : { ativa: query.ativa === 'true' };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.pergunta.findMany({
        where,
        orderBy: { ordem: 'asc' },
        include: {
          area: { select: { id: true, codigo: true, nome: true } },
          ...(query.comAlternativas === 'true'
            ? { alternativas: { include: { pesos: true }, orderBy: { valor: 'asc' as const } } }
            : {}),
        },
        skip: paginacao.skip,
        take: paginacao.take,
      }),
      this.prisma.pergunta.count({ where }),
    ]);
    return montarPagina(data, total, paginacao);
  }

  async buscar(id: string, escopo: Escopo) {
    const pergunta = await this.prisma.pergunta.findUnique({
      where: { id },
      include: {
        area: { select: { id: true, codigo: true, nome: true } },
        alternativas: { include: { pesos: true }, orderBy: { valor: 'asc' } },
      },
    });
    if (!pergunta || (escopo.apenasAtivas && !pergunta.ativa)) {
      throw new NotFoundException('Pergunta não encontrada.');
    }
    return pergunta;
  }

  async criar(body: unknown) {
    const v = new Validador(body);
    const enunciado = v.texto('enunciado', { max: 500 });
    const ordem = v.inteiro('ordem', { min: 0 });
    const ativa = v.booleano('ativa');
    const areaId = v.uuidOuNulo('areaId');
    const peso = lerPeso(v);
    v.lancarSeInvalido();

    if (areaId) await this.exigirArea(areaId);
    return this.prisma.pergunta.create({
      data: {
        enunciado: enunciado!,
        ordem: ordem!,
        ...semUndefined({ ativa, areaId, peso }),
      },
    });
  }

  async atualizar(id: string, body: unknown) {
    const v = new Validador(body);
    const enunciado = v.texto('enunciado', { obrigatorio: false, max: 500 });
    const ordem = v.inteiro('ordem', { obrigatorio: false, min: 0 });
    const ativa = v.booleano('ativa');
    const areaId = v.uuidOuNulo('areaId');
    const peso = lerPeso(v);
    v.lancarSeInvalido();

    const dados = semUndefined({ enunciado, ordem, ativa, areaId, peso });
    exigirAlgumCampo(dados);
    if (areaId) await this.exigirArea(areaId);
    return this.prisma.pergunta.update({ where: { id }, data: dados });
  }

  /**
   * RN12: pergunta que já foi respondida nunca é apagada (preserva o histórico
   * dos resultados) — o caminho é desativá-la (PATCH { ativa: false }).
   */
  async remover(id: string) {
    const respostas = await this.prisma.resposta.count({
      where: { perguntaId: id },
    });
    if (respostas > 0) {
      throw new ConflictException(
        'Esta pergunta já foi respondida e não pode ser apagada. Desative-a (ativa: false).',
      );
    }
    await this.prisma.pergunta.delete({ where: { id } });
  }

  private async exigirArea(areaId: string) {
    const area = await this.prisma.area.findUnique({ where: { id: areaId } });
    if (!area) throw new BadRequestException('areaId não existe.');
  }

  /** Relacionamento 1:N: alternativas de uma pergunta. */
  async listarAlternativas(perguntaId: string, escopo: Escopo) {
    await this.buscar(perguntaId, escopo);
    return this.prisma.alternativa.findMany({
      where: { perguntaId },
      include: { pesos: true },
      orderBy: { texto: 'asc' },
    });
  }

  async criarAlternativa(perguntaId: string, body: unknown) {
    const v = new Validador(body);
    const texto = v.texto('texto', { max: 500 });
    const valor = v.inteiro('valor', { obrigatorio: false, min: 0, max: 4 });
    v.lancarSeInvalido();

    const pergunta = await this.prisma.pergunta.findUnique({
      where: { id: perguntaId },
    });
    if (!pergunta) throw new NotFoundException('Pergunta não encontrada.');

    return this.prisma.alternativa.create({
      data: { texto: texto!, perguntaId, ...(valor === undefined ? {} : { valor }) },
    });
  }
}
