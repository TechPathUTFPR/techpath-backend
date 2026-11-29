import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GEMINI_MODEL, GeminiClient, GeminiHttpError, modelChain } from './gemini.client.js';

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
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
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
