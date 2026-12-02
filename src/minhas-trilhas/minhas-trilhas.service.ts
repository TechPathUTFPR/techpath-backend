import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export type FiltroTrilhas = 'todos' | 'favoritos' | 'recentes';

/**
 * "Minhas trilhas": a trilha de estudos de cada área (etapas ordenadas de
 * trilhas_conteudo) com o progresso e os favoritos do usuário logado.
 * Sempre filtra pelo usuário do token: nunca recebe o id de outro usuário.
 */
@Injectable()
export class MinhasTrilhasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(usuarioId: string, filtro: string | undefined) {
    const f: FiltroTrilhas =
      filtro === 'favoritos' || filtro === 'recentes' ? filtro : 'todos';

    const [areas, progressos, favoritas] = await Promise.all([
      this.prisma.area.findMany({
        where: { ativa: true, trilhas: { some: {} } },
        orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
        include: { trilhas: { select: { id: true } } },
      }),
      this.prisma.progressoTrilha.findMany({
        where: { usuarioId },
        include: { trilha: { select: { areaId: true } } },
      }),
      this.prisma.trilhaFavorita.findMany({ where: { usuarioId } }),
    ]);

    const favoritasIds = new Set(favoritas.map((x) => x.areaId));
    const concluidasPorArea = new Map<string, number>();
    const ultimaAtividade = new Map<string, Date>();
    for (const p of progressos) {
      const areaId = p.trilha.areaId;
      concluidasPorArea.set(areaId, (concluidasPorArea.get(areaId) ?? 0) + 1);
      const atual = ultimaAtividade.get(areaId);
      if (!atual || p.concluidaEm > atual) ultimaAtividade.set(areaId, p.concluidaEm);
    }

    let itens = areas.map((area) => {
      const total = area.trilhas.length;
      const concluidas = concluidasPorArea.get(area.id) ?? 0;
      return {
        areaId: area.id,
        codigo: area.codigo,
        nome: area.nome,
        descricao: area.descricao,
        totalEtapas: total,
        etapasConcluidas: concluidas,
        progresso: total > 0 ? Math.round((concluidas / total) * 100) : 0,
        favorita: favoritasIds.has(area.id),
        ultimaAtividadeEm: ultimaAtividade.get(area.id) ?? null,
      };
    });

    if (f === 'favoritos') itens = itens.filter((i) => i.favorita);
    if (f === 'recentes') {
      itens = itens
        .filter((i) => i.ultimaAtividadeEm)
        .sort(
          (a, b) =>
            b.ultimaAtividadeEm!.getTime() - a.ultimaAtividadeEm!.getTime(),
        );
    }
    return { data: itens, total: itens.length, filtro: f };
  }

  /** Trilha completa de uma área: etapas com o status de conclusão do usuário. */
  async buscar(usuarioId: string, areaId: string) {
    const area = await this.prisma.area.findUnique({
      where: { id: areaId },
      include: {
        trilhas: { orderBy: [{ ordem: 'asc' }, { titulo: 'asc' }] },
      },
    });
    if (!area || area.trilhas.length === 0) {
      throw new NotFoundException('Trilha não encontrada.');
    }

    const [progressos, favorita] = await Promise.all([
      this.prisma.progressoTrilha.findMany({
        where: { usuarioId, trilhaId: { in: area.trilhas.map((t) => t.id) } },
      }),
      this.prisma.trilhaFavorita.findUnique({
        where: { usuarioId_areaId: { usuarioId, areaId } },
      }),
    ]);
    const concluidaEm = new Map(progressos.map((p) => [p.trilhaId, p.concluidaEm]));

    const etapas = area.trilhas.map((t, indice) => ({
      id: t.id,
      numero: indice + 1,
      titulo: t.titulo,
      descricao: t.descricao,
      motivo: t.motivo,
      topicos: t.topicos,
      url: t.url,
      tipo: t.tipo,
      nivel: t.nivel,
      concluida: concluidaEm.has(t.id),
      concluidaEm: concluidaEm.get(t.id) ?? null,
    }));
    const concluidas = etapas.filter((e) => e.concluida).length;
    const proxima = etapas.find((e) => !e.concluida) ?? null;

    return {
      areaId: area.id,
      codigo: area.codigo,
      nome: area.nome,
      descricao: area.descricao,
      favorita: !!favorita,
      totalEtapas: etapas.length,
      etapasConcluidas: concluidas,
      progresso: Math.round((concluidas / etapas.length) * 100),
      proximaEtapaId: proxima?.id ?? null,
      etapas,
    };
  }

  /** Marca a etapa como concluída (idempotente) e devolve o novo estado da trilha. */
  async concluirEtapa(usuarioId: string, trilhaId: string) {
    const etapa = await this.exigirEtapa(trilhaId);
    await this.prisma.progressoTrilha.upsert({
      where: { usuarioId_trilhaId: { usuarioId, trilhaId } },
      create: { usuarioId, trilhaId },
      update: { concluidaEm: new Date() },
    });
    return this.buscar(usuarioId, etapa.areaId);
  }

  /** Desfaz a conclusão da etapa (idempotente). */
  async desfazerEtapa(usuarioId: string, trilhaId: string) {
    const etapa = await this.exigirEtapa(trilhaId);
    await this.prisma.progressoTrilha.deleteMany({
      where: { usuarioId, trilhaId },
    });
    return this.buscar(usuarioId, etapa.areaId);
  }

  async favoritar(usuarioId: string, areaId: string) {
    await this.exigirAreaComTrilha(areaId);
    await this.prisma.trilhaFavorita.upsert({
      where: { usuarioId_areaId: { usuarioId, areaId } },
      create: { usuarioId, areaId },
      update: {},
    });
    return { areaId, favorita: true };
  }

  async desfavoritar(usuarioId: string, areaId: string) {
    await this.prisma.trilhaFavorita.deleteMany({ where: { usuarioId, areaId } });
    return { areaId, favorita: false };
  }

  private async exigirEtapa(trilhaId: string) {
    const etapa = await this.prisma.trilhaConteudo.findUnique({
      where: { id: trilhaId },
    });
    if (!etapa) throw new NotFoundException('Etapa não encontrada.');
    return etapa;
  }

  private async exigirAreaComTrilha(areaId: string) {
    const total = await this.prisma.trilhaConteudo.count({ where: { areaId } });
    if (total === 0) throw new NotFoundException('Trilha não encontrada.');
  }
}
