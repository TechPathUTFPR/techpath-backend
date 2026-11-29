/**
 * Formato da trilha gerada pela IA e o validador da resposta da LLM.
 * A LLM pode responder fora do formato: tudo passa por `parseTrilhaIa`, que
 * rejeita (lança) em vez de repassar lixo para o app.
 */
export interface EtapaTrilhaIa {
  titulo: string;
  descricao: string;
  duracaoSemanas: number;
  topicos: string[];
  pratica: string;
  /** Termos para buscar conteúdo. NÃO pedimos URLs: a LLM inventa links. */
  termosDeBusca: string[];
}

export interface TrilhaIa {
  titulo: string;
  resumo: string;
  porQueCombina: string;
  etapas: EtapaTrilhaIa[];
}

export const MIN_ETAPAS = 3;
export const MAX_ETAPAS = 8;

/** JSON Schema enviado ao Gemini (responseSchema) para forçar o formato. */
export const TRILHA_IA_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    titulo: { type: 'STRING' },
    resumo: { type: 'STRING' },
    porQueCombina: { type: 'STRING' },
    etapas: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          titulo: { type: 'STRING' },
          descricao: { type: 'STRING' },
          duracaoSemanas: { type: 'INTEGER' },
          topicos: { type: 'ARRAY', items: { type: 'STRING' } },
          pratica: { type: 'STRING' },
          termosDeBusca: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['titulo', 'descricao', 'duracaoSemanas', 'topicos', 'pratica', 'termosDeBusca'],
      },
    },
  },
  required: ['titulo', 'resumo', 'porQueCombina', 'etapas'],
} as const;

export class TrilhaIaFormatError extends Error {}

const text = (value: unknown, field: string, max = 600): string => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TrilhaIaFormatError(`Campo "${field}" ausente ou vazio.`);
  }
  return value.trim().slice(0, max);
};

const textList = (value: unknown, field: string, maxItems = 8): string[] => {
  if (!Array.isArray(value)) throw new TrilhaIaFormatError(`Campo "${field}" não é lista.`);
  const items = value
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().slice(0, 120))
    .slice(0, maxItems);
  if (items.length === 0) throw new TrilhaIaFormatError(`Campo "${field}" vazio.`);
  return items;
};

/** Valida e normaliza a resposta da LLM. Aceita string JSON (com ou sem ```). */
export function parseTrilhaIa(raw: unknown): TrilhaIa {
  let data = raw;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try {
      data = JSON.parse(cleaned);
    } catch {
      throw new TrilhaIaFormatError('A resposta não é um JSON válido.');
    }
  }
  if (typeof data !== 'object' || data === null) {
    throw new TrilhaIaFormatError('A resposta não é um objeto.');
  }
  const obj = data as Record<string, unknown>;
  if (!Array.isArray(obj.etapas)) throw new TrilhaIaFormatError('Campo "etapas" não é lista.');
  if (obj.etapas.length < MIN_ETAPAS) {
    throw new TrilhaIaFormatError(`A trilha precisa de ao menos ${MIN_ETAPAS} etapas.`);
  }

  return {
    titulo: text(obj.titulo, 'titulo', 120),
    resumo: text(obj.resumo, 'resumo'),
    porQueCombina: text(obj.porQueCombina, 'porQueCombina'),
    etapas: obj.etapas.slice(0, MAX_ETAPAS).map((e, i) => {
      if (typeof e !== 'object' || e === null) {
        throw new TrilhaIaFormatError(`Etapa ${i + 1} inválida.`);
      }
      const etapa = e as Record<string, unknown>;
      const semanas = Math.round(Number(etapa.duracaoSemanas));
      return {
        titulo: text(etapa.titulo, `etapas[${i}].titulo`, 120),
        descricao: text(etapa.descricao, `etapas[${i}].descricao`),
        duracaoSemanas: Number.isFinite(semanas) ? Math.min(Math.max(semanas, 1), 12) : 2,
        topicos: textList(etapa.topicos, `etapas[${i}].topicos`),
        pratica: text(etapa.pratica, `etapas[${i}].pratica`),
        termosDeBusca: textList(etapa.termosDeBusca, `etapas[${i}].termosDeBusca`, 4),
      };
    }),
  };
}
