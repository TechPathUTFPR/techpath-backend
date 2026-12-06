import {
  encontrarRegra,
  perfilPermitido,
} from './regras-acesso.js';

const id = '11111111-1111-4111-8111-111111111111';
type P = 'ADMIN' | 'EDITOR' | 'USUARIO';

function resultado(metodo: string, caminho: string, perfil: P) {
  const regra = encontrarRegra(metodo, caminho);
  if (!regra) return 'sem-regra';
  return regra.acesso === 'publico' ? 'publico' : perfilPermitido(regra, perfil);
}

describe('tabela de regras de acesso (middleware)', () => {
  it('rotas públicas não exigem login', () => {
    expect(resultado('POST', '/auth/login', 'USUARIO')).toBe('publico');
    expect(resultado('POST', '/auth/register', 'USUARIO')).toBe('publico');
  });

  it('rota sem regra é negada por padrão', () => {
    expect(resultado('GET', '/qualquer-coisa', 'ADMIN')).toBe('sem-regra');
    expect(resultado('DELETE', '/avaliacoes', 'ADMIN')).toBe('sem-regra');
  });

  it('usuários: só ADMIN lista; dono é conferido nas rotas por id', () => {
    expect(resultado('GET', '/usuarios', 'EDITOR')).toBe(false);
    expect(resultado('GET', '/usuarios', 'ADMIN')).toBe(true);
    expect(encontrarRegra('PATCH', `/usuarios/${id}`)?.dono).toBe('usuario');
  });

  it('catálogo: todos leem; só ADMIN e EDITOR escrevem', () => {
    expect(resultado('GET', '/areas', 'USUARIO')).toBe(true);
    expect(resultado('POST', '/areas', 'USUARIO')).toBe(false);
    expect(resultado('POST', '/areas', 'EDITOR')).toBe(true);
    expect(resultado('PUT', `/alternativas/${id}/pesos/${id}`, 'USUARIO')).toBe(false);
  });

  it('avaliações: EDITOR não acessa; PATCH é só do ADMIN; dono é conferido', () => {
    expect(resultado('GET', '/avaliacoes', 'EDITOR')).toBe(false);
    expect(resultado('POST', '/avaliacoes', 'USUARIO')).toBe(true);
    expect(resultado('PATCH', `/avaliacoes/${id}`, 'USUARIO')).toBe(false);
    expect(resultado('PATCH', `/avaliacoes/${id}`, 'ADMIN')).toBe(true);
    expect(encontrarRegra('DELETE', `/avaliacoes/${id}`)?.dono).toBe('avaliacao');
    expect(resultado('PUT', `/avaliacoes/${id}/resultados`, 'USUARIO')).toBe(true);
    expect(encontrarRegra('PATCH', `/respostas/${id}`)?.dono).toBe('resposta');
  });

  it('rotas da interface antiga (/web) não existem mais', () => {
    expect(resultado('GET', '/web/areas', 'ADMIN')).toBe('sem-regra');
  });

  it('questionário e relatório: só quem responde (USUARIO/ADMIN); relatório só do dono', () => {
    expect(resultado('GET', '/avaliacoes/questionario', 'USUARIO')).toBe(true);
    expect(resultado('GET', '/avaliacoes/questionario', 'EDITOR')).toBe(false);
    expect(encontrarRegra('GET', '/avaliacoes/questionario')?.dono).toBeUndefined();
    expect(resultado('GET', `/avaliacoes/${id}/relatorio`, 'USUARIO')).toBe(true);
    expect(encontrarRegra('GET', `/avaliacoes/${id}/relatorio`)?.dono).toBe('avaliacao');
  });

  it('gestão de perguntas (/admin/perguntas): só ADMIN e EDITOR', () => {
    expect(resultado('GET', '/admin/perguntas', 'USUARIO')).toBe(false);
    expect(resultado('POST', '/admin/perguntas', 'EDITOR')).toBe(true);
    expect(resultado('PATCH', `/admin/perguntas/${id}`, 'ADMIN')).toBe(true);
    expect(resultado('DELETE', `/admin/perguntas/${id}`, 'ADMIN')).toBe('sem-regra');
  });

  it('minhas trilhas e progresso: qualquer perfil autenticado', () => {
    expect(resultado('GET', '/minhas-trilhas', 'USUARIO')).toBe(true);
    expect(resultado('PUT', `/minhas-trilhas/${id}/favorita`, 'USUARIO')).toBe(true);
    expect(resultado('PUT', `/trilhas/${id}/progresso`, 'USUARIO')).toBe(true);
    expect(resultado('DELETE', `/trilhas/${id}`, 'USUARIO')).toBe(false);
  });

  it('salvar respostas em lote: PUT (só dono)', () => {
    expect(resultado('PUT', `/avaliacoes/${id}/respostas`, 'USUARIO')).toBe(true);
    expect(resultado('PUT', `/avaliacoes/${id}/respostas`, 'EDITOR')).toBe(false);
    expect(encontrarRegra('PUT', `/avaliacoes/${id}/respostas`)?.dono).toBe('avaliacao');
  });

  it('HEAD é tratado como GET e a barra final é aceita', () => {
    expect(resultado('HEAD', '/areas', 'USUARIO')).toBe(true);
    expect(resultado('GET', '/areas/', 'USUARIO')).toBe(true);
  });
});
