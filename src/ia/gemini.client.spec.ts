import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GEMINI_MODEL, GeminiClient, GeminiHttpError, envMs, modelChain } from './gemini.client.js';

const ok = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const fail = (status: number) => new Response('{}', { status });
const modelOf = (url: unknown) => /models\/([^:]+):/.exec(String(url))?.[1];

describe('modelChain', () => {
  it('usa o padrão e remove repetidos/vazios', () => {
    expect(modelChain(undefined, undefined)).toEqual([DEFAULT_GEMINI_MODEL]);
    expect(modelChain(' a ', 'b, a,,c')).toEqual(['a', 'b', 'c']);
  });
});

describe('GeminiClient (fallback)', () => {
  const env = { ...process.env };
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    process.env.GEMINI_API_KEY = 'teste';
    process.env.GEMINI_MODEL = 'principal';
    process.env.GEMINI_FALLBACK_MODELS = 'reserva';
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    process.env = { ...env };
  });

  // Captura o resultado antes de avançar os timers (evita rejeição "não tratada").
  const run = async () => {
    const settled = new GeminiClient().generateJson('prompt', {}).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    await vi.runAllTimersAsync();
    const r = await settled;
    if (r.ok) return r.value;
    throw r.error;
  };

  it('404 (modelo descontinuado) passa direto para o modelo reserva', async () => {
    fetchMock.mockResolvedValueOnce(fail(404)).mockResolvedValueOnce(ok('{"x":1}'));
    await expect(run()).resolves.toEqual({ text: '{"x":1}', model: 'reserva' });
    expect(fetchMock.mock.calls.map((c) => modelOf(c[0]))).toEqual(['principal', 'reserva']);
  });

  it('503 repete o mesmo modelo uma vez antes de trocar', async () => {
    fetchMock.mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(ok('{}'));
    await expect(run()).resolves.toEqual({ text: '{}', model: 'principal' });

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(ok('{}'));
    await expect(run()).resolves.toEqual({ text: '{}', model: 'reserva' });
  });

  it('tempo esgotado repete o mesmo modelo uma vez', async () => {
    const hang = (_url: unknown, init: { signal: AbortSignal }) =>
      new Promise<Response>((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('abort'))));
    fetchMock.mockImplementationOnce(hang).mockResolvedValueOnce(ok('{}'));
    await expect(run()).resolves.toEqual({ text: '{}', model: 'principal' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('respeita o orçamento total', async () => {
    process.env.GEMINI_TIMEOUT_MS = '70000';
    process.env.GEMINI_TOTAL_BUDGET_MS = '80000';
    const hang = (_url: unknown, init: { signal: AbortSignal }) =>
      new Promise<Response>((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('abort'))));
    fetchMock.mockImplementation(hang);
    await expect(run()).rejects.toThrow(/Tempo esgotado/);
    // 70 s gastos: sobram 10 s. Não repete o mesmo modelo (exige 15 s), mas o reserva usa o resto.
    expect(fetchMock.mock.calls.map((c) => modelOf(c[0]))).toEqual(['principal', 'reserva']);
  });

  it('envMs aplica padrão e limites', () => {
    expect(envMs(undefined, 45000, 5000, 120000)).toBe(45000);
    expect(envMs('abc', 45000, 5000, 120000)).toBe(45000);
    expect(envMs('1000', 45000, 5000, 120000)).toBe(5000);
    expect(envMs('999999', 45000, 5000, 120000)).toBe(120000);
  });

  it('400/403 não insiste e não troca de modelo', async () => {
    fetchMock.mockResolvedValue(fail(403));
    await expect(run()).rejects.toBeInstanceOf(GeminiHttpError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('todos falhando: devolve o último erro', async () => {
    fetchMock.mockResolvedValue(fail(503));
    await expect(run()).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
