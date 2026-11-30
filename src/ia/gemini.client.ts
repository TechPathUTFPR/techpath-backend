import { Injectable, Logger } from '@nestjs/common';

export class LlmUnavailableError extends Error {}

/** Modelo padrão. O gemini-2.5-flash deixou de aceitar novos usuários (404) em 11/2026. */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

/** Resposta da geração: texto cru do modelo e qual modelo respondeu de fato. */
export type GeminiResult = { text: string; model: string };

/** Erro HTTP do Gemini, com o status para decidir entre repetir, trocar de modelo ou desistir. */
export class GeminiHttpError extends LlmUnavailableError {
  constructor(readonly status: number) {
    super(`Gemini respondeu HTTP ${status}.`);
  }
}

/** Sobrecarga/instabilidade momentânea: vale repetir o MESMO modelo uma vez. */
export const isTransientStatus = (status: number) => status === 429 || status === 500 || status === 503;
/** Modelo indisponível/inexistente ou sobrecarregado: vale tentar o PRÓXIMO modelo da lista. */
export const shouldTryNextModel = (status: number) => status === 404 || isTransientStatus(status);

/**
 * Lista de modelos na ordem de tentativa: GEMINI_MODEL (ou o padrão) seguido de
 * GEMINI_FALLBACK_MODELS (separados por vírgula), sem repetições. Pura (testada).
 */
export function modelChain(primary: string | undefined, fallbacks: string | undefined): string[] {
  const list = [primary?.trim() || DEFAULT_GEMINI_MODEL, ...(fallbacks ?? '').split(',')]
    .map((m) => m.trim())
    .filter(Boolean);
  return [...new Set(list)];
}

/** Lê um número de milissegundos do ambiente, com limites. Pura (testada). */
export function envMs(value: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.max(Math.round(n), min), max) : fallback;
}

/** Tempo máximo de UMA chamada ao Gemini (GEMINI_TIMEOUT_MS, padrão 45 s). */
export const geminiTimeoutMs = () => envMs(process.env.GEMINI_TIMEOUT_MS, 45000, 5000, 120000);
/** Tempo total para todas as tentativas e modelos (GEMINI_TOTAL_BUDGET_MS, padrão 80 s). O app espera até 100 s. */
export const geminiTotalBudgetMs = () => envMs(process.env.GEMINI_TOTAL_BUDGET_MS, 80000, 10000, 95000);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Cliente mínimo da API do Google Gemini (REST). A chave fica SOMENTE no
 * servidor (GEMINI_API_KEY); o app mobile nunca a recebe.
 *
 * Resiliência: em 429/500/503, tempo esgotado ou falha de rede repete o mesmo modelo uma
 * vez; se ainda falhar, ou em 404 (modelo descontinuado), passa para o próximo modelo de
 * GEMINI_FALLBACK_MODELS. Erros 400/401/403 (pedido ou chave inválidos) não insistem.
 * Tudo respeita GEMINI_TIMEOUT_MS (por chamada) e GEMINI_TOTAL_BUDGET_MS (total).
 */
@Injectable()
export class GeminiClient {
  private readonly logger = new Logger(GeminiClient.name);

  /** Modelo principal (o primeiro da lista). */
  get model(): string {
    return this.models[0];
  }

  get models(): string[] {
    return modelChain(process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODELS);
  }

  get configured(): boolean {
    return !!process.env.GEMINI_API_KEY?.trim();
  }

  /** Gera JSON seguindo `responseSchema`. Devolve o texto cru e o modelo que respondeu. */
  async generateJson(
    prompt: string,
    responseSchema: object,
    timeoutMs = geminiTimeoutMs(),
    totalBudgetMs = geminiTotalBudgetMs(),
  ): Promise<GeminiResult> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) throw new LlmUnavailableError('GEMINI_API_KEY não configurada no servidor.');

    // Orçamento total: o app espera no máximo 100 s pela resposta da nossa API.
    const deadline = Date.now() + totalBudgetMs;
    let lastError: unknown = new LlmUnavailableError('Nenhum modelo do Gemini configurado.');
    for (const model of this.models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const remaining = deadline - Date.now();
        // Uma nova tentativa só vale a pena com tempo razoável sobrando.
        if (remaining < (attempt === 0 ? 5000 : 15000)) break;
        try {
          const text = await this.call(apiKey, model, prompt, responseSchema, Math.min(timeoutMs, remaining));
          return { text, model };
        } catch (error) {
          lastError = error;
          const status = error instanceof GeminiHttpError ? error.status : null;
          this.logger.warn(`Modelo ${model}, tentativa ${attempt + 1}: ${(error as Error).message}`);
          // Sobrecarga (429/500/503), tempo esgotado ou falha de rede: repete o mesmo modelo uma vez.
          const transient = status === null || isTransientStatus(status);
          if (transient && attempt === 0) {
            await sleep(status === null ? 500 : 2000);
            continue;
          }
          break; // vai para o próximo modelo (ou desiste, abaixo)
        }
      }
      const status = lastError instanceof GeminiHttpError ? lastError.status : null;
      // Rede/timeout/resposta vazia também tentam o próximo modelo; 400/401/403 não.
      if (status !== null && !shouldTryNextModel(status)) break;
      if (deadline - Date.now() < 5000) break;
    }
    throw lastError;
  }

  private async call(
    apiKey: string,
    model: string,
    prompt: string,
    responseSchema: object,
    timeoutMs: number,
  ): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.7,
              responseMimeType: 'application/json',
              responseSchema,
              // Opcional: menos "raciocínio" = resposta mais rápida (ex.: GEMINI_THINKING_LEVEL=low).
              ...(process.env.GEMINI_THINKING_LEVEL?.trim()
                ? { thinkingConfig: { thinkingLevel: process.env.GEMINI_THINKING_LEVEL.trim() } }
                : {}),
            },
          }),
          signal: controller.signal,
        },
      );
      if (!response.ok) throw new GeminiHttpError(response.status);
      const data = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const textOut = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!textOut.trim()) throw new LlmUnavailableError('Gemini devolveu resposta vazia.');
      return textOut;
    } catch (error) {
      if (error instanceof LlmUnavailableError) throw error;
      throw new LlmUnavailableError(
        controller.signal.aborted ? 'Tempo esgotado ao consultar o Gemini.' : 'Falha de rede ao consultar o Gemini.',
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
