import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Validador } from '../common/validation.js';
import {
  lerPaginacao,
  montarPagina,
  PaginaQuery,
} from '../common/pagination.js';

export interface AlternativasQuery extends PaginaQuery {
  perguntaId?: string;
}

@Injectable()
export class AlternativasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(query: AlternativasQuery) {
    const paginacao = lerPaginacao(query);
    const where = query.perguntaId ? { perguntaId: query.perguntaId } : {};
    const [data, total] = await this.prisma.$transaction([
      this.prisma.alternativa.findMany({
        where,
        include: { pesos: true },
        orderBy: { texto: 'asc' },
        skip: paginacao.skip,
        take: paginacao.take,
      }),
      this.prisma.alternativa.count({ where }),
    ]);
    return montarPagina(data, total, paginacao);
  }

  async buscar(id: string) {
    const alternativa = await this.prisma.alternativa.findUnique({
      where: { id },
      include: { pesos: true },
    });
    if (!alternativa) throw new NotFoundException('Alternativa não encontrada.');
    return alternativa;
  }

  /** A alternativa só pode mudar de texto; ela pertence sempre à mesma pergunta. */
  atualizar(id: string, body: unknown) {
    const v = new Validador(body);
    const texto = v.texto('texto', { max: 500 });
    const valor = v.inteiro('valor', { obrigatorio: false, min: 0, max: 4 });
    v.lancarSeInvalido();

    return this.prisma.alternativa.update({
      where: { id },
      data: { texto: texto!, ...(valor === undefined ? {} : { valor }) },
    });
  }

  async remover(id: string) {
    await this.prisma.alternativa.delete({ where: { id } });
  }

  // ---------------------------------------------------------------
  // Relacionamento N:N Alternativa <-> Área (tabela alternativa_peso)
  // ---------------------------------------------------------------

  async listarPesos(alternativaId: string) {
    await this.buscar(alternativaId);
    return this.prisma.alternativaPeso.findMany({
      where: { alternativaId },
      include: { area: true },
    });
  }

  /** Cria ou atualiza o peso da alternativa para a área (PUT é idempotente). */
  async definirPeso(alternativaId: string, areaId: string, body: unknown) {
    const v = new Validador(body);
    const peso = v.inteiro('peso', { min: 0, max: 100 });
    v.lancarSeInvalido();

    await this.buscar(alternativaId);
    const area = await this.prisma.area.findUnique({ where: { id: areaId } });
    if (!area) throw new NotFoundException('Área não encontrada.');

    return this.prisma.alternativaPeso.upsert({
      where: { alternativaId_areaId: { alternativaId, areaId } },
      create: { alternativaId, areaId, peso: peso! },
      update: { peso: peso! },
    });
  }

  async removerPeso(alternativaId: string, areaId: string) {
    const existe = await this.prisma.alternativaPeso.findUnique({
      where: { alternativaId_areaId: { alternativaId, areaId } },
    });
    if (!existe) {
      throw new NotFoundException('Peso não encontrado para essa combinação.');
    }
    await this.prisma.alternativaPeso.delete({
      where: { alternativaId_areaId: { alternativaId, areaId } },
    });
  }
}
