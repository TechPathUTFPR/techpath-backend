import { eligibleQuestions, shuffle } from './shuffle.js';

describe('shuffle', () => {
  it('mantém os mesmos itens', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    expect([...shuffle(items)].sort((a, b) => a - b)).toEqual(items);
  });

  it('é determinístico com um gerador fixo', () => {
    expect(shuffle([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
  });
});

describe('eligibleQuestions (RN13)', () => {
  const q = (codigo: string, ativa = true, areaAtiva = true) => ({
    ativa,
    area: { codigo, ativa: areaAtiva },
  });

  it('exclui área com menos de 5 perguntas ativas', () => {
    const perguntas = [
      ...Array.from({ length: 5 }, () => q('DEV')),
      ...Array.from({ length: 4 }, () => q('UX')),
      q('UX', false),
    ];
    expect(eligibleQuestions(perguntas).every((p) => p.area.codigo === 'DEV')).toBe(true);
  });

  it('exclui área desativada e perguntas desativadas (CT14)', () => {
    const perguntas = [
      ...Array.from({ length: 6 }, () => q('QA')),
      q('QA', false),
      ...Array.from({ length: 5 }, () => q('PRD', true, false)),
    ];
    const result = eligibleQuestions(perguntas);
    expect(result).toHaveLength(6);
    expect(result.every((p) => p.ativa && p.area.codigo === 'QA')).toBe(true);
  });
});
