import { BadRequestException } from '@nestjs/common';
import { emailValido, exigirAlgumCampo, semUndefined, Validador } from './validation.js';

describe('Validador', () => {
  it('aceita um corpo válido e normaliza texto e e-mail', () => {
    const v = new Validador({ nome: '  Maria ', email: 'Maria@Example.COM' });
    expect(v.texto('nome')).toBe('Maria');
    expect(v.email()).toBe('maria@example.com');
    expect(() => v.lancarSeInvalido()).not.toThrow();
  });

  it('acumula todos os erros em um único BadRequest', () => {
    const v = new Validador({ email: 'invalido', senha: '123' });
    v.texto('nome');
    v.email();
    v.senha();

    try {
      v.lancarSeInvalido();
      throw new Error('deveria ter lançado');
    } catch (erro) {
      expect(erro).toBeInstanceOf(BadRequestException);
      const resposta = (erro as BadRequestException).getResponse() as {
        message: string[];
      };
      expect(resposta.message).toHaveLength(3);
    }
  });

  it('trata corpo que não é objeto como vazio', () => {
    const v = new Validador('texto');
    v.texto('nome');
    expect(() => v.lancarSeInvalido()).toThrow(BadRequestException);
  });

  it('campos opcionais ausentes retornam undefined sem erro', () => {
    const v = new Validador({});
    expect(v.texto('nome', { obrigatorio: false })).toBeUndefined();
    expect(v.inteiro('ordem', { obrigatorio: false })).toBeUndefined();
    expect(v.uuid('areaId', false)).toBeUndefined();
    expect(() => v.lancarSeInvalido()).not.toThrow();
  });

  it('valida inteiros, limites, uuid, data e opções', () => {
    const v = new Validador({
      ordem: 1.5,
      peso: 500,
      areaId: 'abc',
      data: 'ontem',
      perfil: 'ROOT',
    });
    v.inteiro('ordem');
    v.inteiro('peso', { min: 0, max: 100 });
    v.uuid('areaId');
    v.data('data');
    v.opcao('perfil', ['ADMIN', 'EDITOR', 'USUARIO']);

    try {
      v.lancarSeInvalido();
      throw new Error('deveria ter lançado');
    } catch (erro) {
      const resposta = (erro as BadRequestException).getResponse() as {
        message: string[];
      };
      expect(resposta.message).toHaveLength(5);
    }
  });

  it('aceita null para limpar campos anuláveis', () => {
    const v = new Validador({ descricao: null, areaResultadoId: null, d: null });
    expect(v.textoOuNulo('descricao')).toBeNull();
    expect(v.uuidOuNulo('areaResultadoId')).toBeNull();
    expect(v.data('d')).toBeNull();
    expect(() => v.lancarSeInvalido()).not.toThrow();
  });

  it('semUndefined remove somente chaves undefined (mantém null)', () => {
    expect(semUndefined({ a: 1, b: undefined, c: null })).toEqual({
      a: 1,
      c: null,
    });
  });

  it('exigirAlgumCampo rejeita objeto vazio', () => {
    expect(() => exigirAlgumCampo({})).toThrow(BadRequestException);
    expect(() => exigirAlgumCampo({ a: 1 })).not.toThrow();
  });
});

describe('emailValido', () => {
  it.each([
    'maria@example.com',
    'erickazevedo@alunos.utfpr.edu.br',
    'nome.sobrenome+tag@gmail.com',
    'a_b-c@sub-dominio.com.br',
  ])('aceita %s', (email) => {
    expect(emailValido(email)).toBe(true);
  });

  it.each([
    'karolini@gmai',
    'karolinibau06@gmail.c',
    'sem-arroba.com',
    'nome@',
    '@dominio.com',
    'nome@dominio..com',
    'nome@-dominio.com',
    '.nome@dominio.com',
    'nome.@dominio.com',
    'no..me@dominio.com',
    'nome com espaco@dominio.com',
    'nome@dominio.c0m',
  ])('recusa %s', (email) => {
    expect(emailValido(email)).toBe(false);
  });
});
