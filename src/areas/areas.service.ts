import { Injectable, NotFoundException } from '@nestjs/common';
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

/** Código estável da área (DEV, UX...): 2 a 10 letras, sempre em maiúsculas. */
function lerCodigo(v: Validador, obrigatorio: boolean): string | undefined {
  const codigo = v.texto('codigo', { obrigatorio, min: 2, max: 10 });
  if (codigo === undefined) return undefined;
  if (!/^[A-Za-z]+$/.test(codigo)) {
    v.erro('codigo deve conter apenas letras (ex.: DEV, UX, QA).');
    return undefined;
  }
  return codigo.toUpperCase();
}

@Injectable()
export class AreasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(query: PaginaQuery) {
    const paginacao = lerPaginacao(query);
    const [data, total] = await this.prisma.$transaction([
      this.prisma.area.findMany({
        orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
        skip: paginacao.skip,
        take: paginacao.take,
      }),
      this.prisma.area.count(),
    ]);
    return montarPagina(data, total, paginacao);
  }

  async buscar(id: string) {
    const area = await this.prisma.area.findUnique({ where: { id } });
    if (!area) throw new NotFoundException('Área não encontrada.');
    return area;
  }

  criar(body: unknown) {
    const v = new Validador(body);
    const nome = v.texto('nome', { max: 100 });
    const codigo = lerCodigo(v, false);
    const descricao = v.textoOuNulo('descricao');
    const icone = v.textoOuNulo('icone', 100);
    const ativa = v.booleano('ativa');
    const ordem = v.inteiro('ordem', { obrigatorio: false, min: 0 });
    v.lancarSeInvalido();

    return this.prisma.area.create({
      data: { nome: nome!, ...semUndefined({ codigo, descricao, icone, ativa, ordem }) },
    });
  }

  atualizar(id: string, body: unknown) {
    const v = new Validador(body);
    const nome = v.texto('nome', { obrigatorio: false, max: 100 });
    const codigo = lerCodigo(v, false);
    const descricao = v.textoOuNulo('descricao');
    const icone = v.textoOuNulo('icone', 100);
    const ativa = v.booleano('ativa');
    const ordem = v.inteiro('ordem', { obrigatorio: false, min: 0 });
    v.lancarSeInvalido();

    const dados = semUndefined({ nome, codigo, descricao, icone, ativa, ordem });
    exigirAlgumCampo(dados);
    return this.prisma.area.update({ where: { id }, data: dados });
  }

  async remover(id: string) {
    await this.prisma.area.delete({ where: { id } });
  }

  /** Relacionamento 1:N: trilhas de conteúdo de uma área. */
  async listarTrilhas(areaId: string, query: PaginaQuery) {
    await this.buscar(areaId);
    const paginacao = lerPaginacao(query);
    const where = { areaId };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.trilhaConteudo.findMany({
        where,
        orderBy: [{ ordem: 'asc' }, { titulo: 'asc' }],
        skip: paginacao.skip,
        take: paginacao.take,
      }),
      this.prisma.trilhaConteudo.count({ where }),
    ]);
    return montarPagina(data, total, paginacao);
  }
}
