import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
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

export interface TrilhasQuery extends PaginaQuery {
  areaId?: string;
  tipo?: string;
  nivel?: string;
}

/** "topicos": lista opcional de até 20 textos ("O que você vai aprender?"). */
function lerTopicos(v: Validador, body: unknown): string[] | undefined {
  const bruto = (body as Record<string, unknown> | null)?.topicos;
  if (bruto === undefined) return undefined;
  if (
    !Array.isArray(bruto) ||
    bruto.length > 20 ||
    bruto.some((t) => typeof t !== 'string' || !t.trim() || t.length > 300)
  ) {
    v.erro('topicos deve ser uma lista de até 20 textos não vazios.');
    return undefined;
  }
  return bruto.map((t: string) => t.trim());
}

@Injectable()
export class TrilhasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(query: TrilhasQuery) {
    const paginacao = lerPaginacao(query);
    const where = {
      ...(query.areaId ? { areaId: query.areaId } : {}),
      ...(query.tipo ? { tipo: query.tipo } : {}),
      ...(query.nivel ? { nivel: query.nivel } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.trilhaConteudo.findMany({
        where,
        orderBy: [{ areaId: 'asc' }, { ordem: 'asc' }, { titulo: 'asc' }],
        skip: paginacao.skip,
        take: paginacao.take,
      }),
      this.prisma.trilhaConteudo.count({ where }),
    ]);
    return montarPagina(data, total, paginacao);
  }

  async buscar(id: string) {
    const trilha = await this.prisma.trilhaConteudo.findUnique({
      where: { id },
    });
    if (!trilha) throw new NotFoundException('Trilha não encontrada.');
    return trilha;
  }

  async criar(body: unknown) {
    const v = new Validador(body);
    const areaId = v.uuid('areaId');
    const titulo = v.texto('titulo', { max: 200 });
    const url = v.texto('url', { max: 2000 });
    const tipo = v.texto('tipo', { max: 50 });
    const nivel = v.texto('nivel', { max: 50 });
    const ordem = v.inteiro('ordem', { obrigatorio: false, min: 0 });
    const descricao = v.textoOuNulo('descricao', 500);
    const motivo = v.textoOuNulo('motivo', 2000);
    const topicos = lerTopicos(v, body);
    v.lancarSeInvalido();

    await this.exigirArea(areaId!);

    return this.prisma.trilhaConteudo.create({
      data: {
        areaId: areaId!,
        titulo: titulo!,
        url: url!,
        tipo: tipo!,
        nivel: nivel!,
        ...semUndefined({ ordem, descricao, motivo, topicos }),
      },
    });
  }

  async atualizar(id: string, body: unknown) {
    const v = new Validador(body);
    const areaId = v.uuid('areaId', false);
    const titulo = v.texto('titulo', { obrigatorio: false, max: 200 });
    const url = v.texto('url', { obrigatorio: false, max: 2000 });
    const tipo = v.texto('tipo', { obrigatorio: false, max: 50 });
    const nivel = v.texto('nivel', { obrigatorio: false, max: 50 });
    const ordem = v.inteiro('ordem', { obrigatorio: false, min: 0 });
    const descricao = v.textoOuNulo('descricao', 500);
    const motivo = v.textoOuNulo('motivo', 2000);
    const topicos = lerTopicos(v, body);
    v.lancarSeInvalido();

    const dados = semUndefined({
      areaId,
      titulo,
      url,
      tipo,
      nivel,
      ordem,
      descricao,
      motivo,
      topicos,
    });
    exigirAlgumCampo(dados);
    if (areaId) await this.exigirArea(areaId);

    return this.prisma.trilhaConteudo.update({ where: { id }, data: dados });
  }

  async remover(id: string) {
    await this.prisma.trilhaConteudo.delete({ where: { id } });
  }

  private async exigirArea(areaId: string) {
    const area = await this.prisma.area.findUnique({ where: { id: areaId } });
    if (!area) throw new BadRequestException('areaId não existe.');
  }
}
