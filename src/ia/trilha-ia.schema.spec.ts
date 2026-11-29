import { parseTrilhaIa, TrilhaIaFormatError } from './trilha-ia.schema.js';

const etapa = (n: number) => ({
  titulo: `Etapa ${n}`,
  descricao: 'Descrição',
  duracaoSemanas: 2,
  topicos: ['a', 'b'],
  pratica: 'Faça algo',
  termosDeBusca: ['termo 1', 'termo 2'],
});
const valida = {
  titulo: 'Trilha',
  resumo: 'Resumo',
  porQueCombina: 'Porque sim',
  etapas: [etapa(1), etapa(2), etapa(3), etapa(4)],
};

describe('parseTrilhaIa', () => {
  it('aceita um objeto válido', () => {
    expect(parseTrilhaIa(valida).etapas).toHaveLength(4);
  });

  it('aceita JSON em texto, inclusive dentro de bloco ```json', () => {
    expect(parseTrilhaIa('```json\n' + JSON.stringify(valida) + '\n```').titulo).toBe('Trilha');
  });

  it('rejeita texto que não é JSON', () => {
    expect(() => parseTrilhaIa('Claro! Aqui está sua trilha:')).toThrow(TrilhaIaFormatError);
  });

  it('rejeita trilha com menos de 3 etapas', () => {
    expect(() => parseTrilhaIa({ ...valida, etapas: [etapa(1)] })).toThrow(TrilhaIaFormatError);
  });

  it('rejeita campo obrigatório vazio', () => {
    expect(() => parseTrilhaIa({ ...valida, resumo: '  ' })).toThrow(TrilhaIaFormatError);
  });

  it('limita a duração entre 1 e 12 semanas e corta etapas extras', () => {
    const muitas = Array.from({ length: 12 }, (_, i) => ({ ...etapa(i), duracaoSemanas: 99 }));
    const trilha = parseTrilhaIa({ ...valida, etapas: muitas });
    expect(trilha.etapas).toHaveLength(8);
    expect(trilha.etapas[0].duracaoSemanas).toBe(12);
  });
});
