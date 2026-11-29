import { montarPromptTrilha, normalizarPreferencias } from './trilha-ia.prompt.js';

describe('normalizarPreferencias', () => {
  it('usa padrões seguros para entrada inválida', () => {
    expect(normalizarPreferencias({ horasPorSemana: 'x', nivel: 'hacker' })).toEqual({
      objetivo: '',
      horasPorSemana: 6,
      nivel: 'iniciante',
    });
  });

  it('limita horas e tamanho do objetivo', () => {
    const prefs = normalizarPreferencias({ horasPorSemana: 500, objetivo: 'a'.repeat(900) });
    expect(prefs.horasPorSemana).toBe(40);
    expect(prefs.objetivo).toHaveLength(500);
  });
});

describe('montarPromptTrilha', () => {
  it('inclui área principal, ranking e proíbe URLs', () => {
    const prompt = montarPromptTrilha(
      {
        avaliacaoId: 'x',
        concluidaEm: new Date(),
        perfilHibrido: false,
        perfilEmDescoberta: false,
        respostasUniformes: false,
        areaPrincipal: { codigo: 'QA', nome: 'Qualidade de Software (QA)' },
        areasPrincipais: [{ codigo: 'QA', nome: 'Qualidade de Software (QA)' }],
        ranking: [
          { posicao: 1, codigo: 'QA', nome: 'Qualidade de Software (QA)', descricao: '', pontos: 18, pontosMax: 20, percentual: 90, principal: true, justificativa: '' },
        ],
      },
      normalizarPreferencias({ objetivo: 'Quero meu primeiro estágio' }),
    );
    expect(prompt).toContain('Qualidade de Software (QA)');
    expect(prompt).toContain('1. Qualidade de Software (QA) (QA): 90%');
    expect(prompt).toContain('NÃO invente links');
    expect(prompt).toContain('Quero meu primeiro estágio');
  });
});
