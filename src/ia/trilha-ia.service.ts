import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AvaliacoesService } from '../avaliacoes/avaliacoes.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GeminiClient, LlmUnavailableError, geminiTimeoutMs, geminiTotalBudgetMs } from './gemini.client.js';
import { montarPromptTrilha, normalizarPreferencias } from './trilha-ia.prompt.js';
import {
  parseTrilhaIa,
  TRILHA_IA_RESPONSE_SCHEMA,
  type TrilhaIa,
  TrilhaIaFormatError,
} from './trilha-ia.schema.js';

export interface TrilhaIaView {
  avaliacaoId: string;
  modelo: string;
  geradaEm: Date;
  trilha: TrilhaIa;
}

/** Intervalo mínimo entre gerações do mesmo usuário (protege a cota grátis). */
const COOLDOWN_MS = 15_000;

@Injectable()
export class TrilhaIaService {
  private readonly logger = new Logger(TrilhaIaService.name);
  private readonly lastCall = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly avaliacoes: AvaliacoesService,
    private readonly gemini: GeminiClient,
  ) {}

  /** GET — última trilha salva para a avaliação (404 se ainda não gerou). */
  async buscar(usuarioId: string, avaliacaoId: string): Promise<TrilhaIaView> {
    await this.avaliacoes.resultado(usuarioId, avaliacaoId); // 404/409 de posse e status
    const salva = await this.prisma.trilhaIa.findUnique({ where: { avaliacaoId } });
    if (!salva) throw new NotFoundException('Nenhuma trilha gerada para esta avaliação.');
    return {
      avaliacaoId,
      modelo: salva.modelo,
      geradaEm: salva.geradaEm,
      trilha: salva.conteudo as unknown as TrilhaIa,
    };
  }

  /** POST — gera (ou regenera) a trilha com o Gemini e salva. */
  async gerar(usuarioId: string, avaliacaoId: string, body: unknown): Promise<TrilhaIaView> {
    const resultado = await this.avaliacoes.resultado(usuarioId, avaliacaoId);

    const now = Date.now();
    const last = this.lastCall.get(usuarioId) ?? 0;
    if (now - last < COOLDOWN_MS) {
      throw new HttpException(
        'Aguarde alguns segundos antes de gerar outra trilha.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.lastCall.set(usuarioId, now);

    if (!this.gemini.configured) {
      throw new ServiceUnavailableException('A geração por IA não está configurada no servidor.');
    }

    const prompt = montarPromptTrilha(resultado, normalizarPreferencias(body));
    let trilha: TrilhaIa;
    let modelo: string;
    try {
      ({ trilha, modelo } = await this.tentarGerar(prompt));
    } catch (error) {
      this.logger.warn(`Falha ao gerar trilha: ${(error as Error).message}`);
      if (error instanceof TrilhaIaFormatError) {
        throw new BadGatewayException('A IA respondeu fora do formato esperado. Tente novamente.');
      }
      throw new ServiceUnavailableException('O serviço de IA está indisponível no momento.');
    }

    const salva = await this.prisma.trilhaIa.upsert({
      where: { avaliacaoId },
      update: { conteudo: trilha as object, modelo },
      create: { avaliacaoId, conteudo: trilha as object, modelo },
    });
    return { avaliacaoId, modelo: salva.modelo, geradaEm: salva.geradaEm, trilha };
  }

  /** Uma nova tentativa se a LLM responder fora do formato. */
  private async tentarGerar(prompt: string): Promise<{ trilha: TrilhaIa; modelo: string }> {
    let ultimoErro: unknown;
    // Mesmo orçamento total do cliente: a nova tentativa por formato só usa o tempo que sobrar.
    const deadline = Date.now() + geminiTotalBudgetMs();
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const restante = deadline - Date.now();
      if (tentativa > 0 && restante < 15000) break; // sem tempo para outra tentativa
      try {
        const { text, model } = await this.gemini.generateJson(
          prompt,
          TRILHA_IA_RESPONSE_SCHEMA,
          geminiTimeoutMs(),
          restante,
        );
        return { trilha: parseTrilhaIa(text), modelo: model };
      } catch (error) {
        ultimoErro = error;
        if (error instanceof LlmUnavailableError) break; // rede/cota: não insiste
      }
    }
    throw ultimoErro;
  }

  /** DELETE — apaga a trilha gerada (o app volta para a trilha padrão). */
  async excluir(usuarioId: string, avaliacaoId: string): Promise<void> {
    await this.avaliacoes.resultado(usuarioId, avaliacaoId);
    await this.prisma.trilhaIa.deleteMany({ where: { avaliacaoId } });
  }
}
