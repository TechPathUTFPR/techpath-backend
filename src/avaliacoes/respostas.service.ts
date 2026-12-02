import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Validador } from '../common/validation.js';
import { AvaliacoesService } from './avaliacoes.service.js';

@Injectable()
export class RespostasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avaliacoesService: AvaliacoesService,
  ) {}

  async listar(avaliacaoId: string) {
    await this.avaliacoesService.exigirExistente(avaliacaoId);
    return this.prisma.resposta.findMany({
      where: { avaliacaoId },
      include: { pergunta: true, alternativa: true },
      orderBy: { pergunta: { ordem: 'asc' } },
    });
  }

  async criar(avaliacaoId: string, body: unknown) {
    const avaliacao =
      await this.avaliacoesService.exigirExistente(avaliacaoId);
    this.exigirAberta(avaliacao.concluidaEm);

    const v = new Validador(body);
    const perguntaId = v.uuid('perguntaId');
    const alternativaId = v.uuid('alternativaId');
    v.lancarSeInvalido();

    await this.validarPerguntaEAlternativa(perguntaId!, alternativaId!);

    // Se já existe resposta para a pergunta, o índice único gera P2002 -> 409.
    return this.prisma.resposta.create({
      data: {
        avaliacaoId,
        perguntaId: perguntaId!,
        alternativaId: alternativaId!,
      },
    });
  }

  /**
   * Salva várias respostas de uma vez: cria as novas e troca a alternativa das
   * que já existem (upsert por avaliação + pergunta), tudo em uma transação.
   * Usado pela tela do questionário (um único botão "Salvar") e por
   * PUT /avaliacoes/:id/respostas.
   */
  async salvarLote(avaliacaoId: string, body: unknown) {
    const avaliacao = await this.avaliacoesService.exigirExistente(avaliacaoId);
    this.exigirAberta(avaliacao.concluidaEm);

    const itens = (body as { respostas?: unknown } | null)?.respostas;
    if (!Array.isArray(itens) || itens.length === 0 || itens.length > 200) {
      throw new BadRequestException(
        'respostas deve ser uma lista com 1 a 200 itens.',
      );
    }

    const erros: string[] = [];
    const lista: { perguntaId: string; alternativaId: string }[] = [];
    for (const [i, item] of itens.entries()) {
      const v = new Validador(item);
      const perguntaId = v.uuid('perguntaId');
      const alternativaId = v.uuid('alternativaId');
      try {
        v.lancarSeInvalido();
        lista.push({ perguntaId: perguntaId!, alternativaId: alternativaId! });
      } catch (erro) {
        const resposta = (erro as BadRequestException).getResponse() as {
          message: string[];
        };
        erros.push(...resposta.message.map((m) => `respostas[${i}].${m}`));
      }
    }
    if (new Set(lista.map((l) => l.perguntaId)).size !== lista.length) {
      erros.push('Há perguntas repetidas na lista de respostas.');
    }
    if (erros.length > 0) throw new BadRequestException(erros);

    // Valida tudo de uma vez: pergunta ativa e alternativa pertence à pergunta.
    const [perguntas, alternativas] = await Promise.all([
      this.prisma.pergunta.findMany({
        where: { id: { in: lista.map((l) => l.perguntaId) }, ativa: true },
        select: { id: true },
      }),
      this.prisma.alternativa.findMany({
        where: { id: { in: lista.map((l) => l.alternativaId) } },
        select: { id: true, perguntaId: true },
      }),
    ]);
    const ativas = new Set(perguntas.map((p) => p.id));
    const perguntaDaAlternativa = new Map(
      alternativas.map((a) => [a.id, a.perguntaId]),
    );
    for (const [i, item] of lista.entries()) {
      if (!ativas.has(item.perguntaId)) {
        erros.push(`respostas[${i}].perguntaId não existe ou está inativa.`);
      } else if (
        perguntaDaAlternativa.get(item.alternativaId) !== item.perguntaId
      ) {
        erros.push(
          `respostas[${i}].alternativaId não existe ou não pertence à pergunta.`,
        );
      }
    }
    if (erros.length > 0) throw new BadRequestException(erros);

    await this.prisma.$transaction(
      lista.map((item) =>
        this.prisma.resposta.upsert({
          where: {
            avaliacaoId_perguntaId: {
              avaliacaoId,
              perguntaId: item.perguntaId,
            },
          },
          create: { avaliacaoId, ...item },
          update: { alternativaId: item.alternativaId },
        }),
      ),
    );

    return this.listar(avaliacaoId);
  }

  async buscar(id: string) {
    return this.carregar(id);
  }

  /** Troca a alternativa escolhida (a pergunta não muda). */
  async atualizar(id: string, body: unknown) {
    const resposta = await this.carregar(id);
    this.exigirAberta(resposta.avaliacao.concluidaEm);

    const v = new Validador(body);
    const alternativaId = v.uuid('alternativaId');
    v.lancarSeInvalido();

    await this.validarPerguntaEAlternativa(resposta.perguntaId, alternativaId!);

    return this.prisma.resposta.update({
      where: { id },
      data: { alternativaId: alternativaId! },
    });
  }

  async remover(id: string) {
    const resposta = await this.carregar(id);
    this.exigirAberta(resposta.avaliacao.concluidaEm);
    await this.prisma.resposta.delete({ where: { id } });
  }

  private async carregar(id: string) {
    const resposta = await this.prisma.resposta.findUnique({
      where: { id },
      include: { avaliacao: true },
    });
    if (!resposta) throw new NotFoundException('Resposta não encontrada.');
    return resposta;
  }

  private exigirAberta(concluidaEm: Date | null) {
    if (concluidaEm) {
      throw new ConflictException(
        'A avaliação já foi concluída. Apague o resultado para alterar respostas.',
      );
    }
  }

  private async validarPerguntaEAlternativa(
    perguntaId: string,
    alternativaId: string,
  ) {
    const pergunta = await this.prisma.pergunta.findUnique({
      where: { id: perguntaId },
    });
    if (!pergunta || !pergunta.ativa) {
      throw new BadRequestException('perguntaId não existe ou está inativa.');
    }

    // A alternativa precisa pertencer à pergunta respondida.
    const alternativa = await this.prisma.alternativa.findFirst({
      where: { id: alternativaId, perguntaId },
    });
    if (!alternativa) {
      throw new BadRequestException(
        'alternativaId não existe ou não pertence à pergunta informada.',
      );
    }
  }
}
