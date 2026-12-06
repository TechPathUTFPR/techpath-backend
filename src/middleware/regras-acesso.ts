import type { PerfilUsuario } from '../auth/perfil.js';

/**
 * TABELA ÚNICA DE PERMISSÕES.
 *
 * Todas as regras de "quem pode acessar o quê" ficam aqui e são aplicadas
 * pelos middlewares (AutenticacaoMiddleware + AutorizacaoMiddleware).
 * Controllers e services NÃO decidem permissões.
 *
 * A primeira regra que casa (método + caminho) vale. Rota sem regra = negada
 * (a requisição recebe 404 e nunca chega a um controller).
 */

/** 'publico' = sem login; 'autenticado' = qualquer perfil; lista = só esses perfis. */
export type Acesso = 'publico' | 'autenticado' | readonly PerfilUsuario[];

/** Recurso cujo dono precisa ser conferido (ADMIN sempre passa). */
export type TipoDono = 'usuario' | 'avaliacao' | 'resposta';

export interface RegraAcesso {
  metodos: readonly string[];
  padrao: RegExp;
  acesso: Acesso;
  dono?: TipoDono;
}

const ADMIN = ['ADMIN'] as const;
const CATALOGO = ['ADMIN', 'EDITOR'] as const; // gerenciam o catálogo
const AVALIACOES = ['ADMIN', 'USUARIO'] as const; // EDITOR não acessa avaliações

function regra(
  metodos: string,
  caminho: string,
  acesso: Acesso,
  dono?: TipoDono,
): RegraAcesso {
  const padrao = new RegExp(
    '^' +
      caminho.replace(/:[a-zA-Z]+/g, '[^/]+').replace(/\//g, '\\/') +
      '\\/?$',
  );
  return { metodos: metodos.split('|'), padrao, acesso, dono };
}

export const REGRAS: readonly RegraAcesso[] = [
  // ------------------------------------------------------------- Públicas
  regra('GET', '/', 'publico'),
  regra('GET', '/docs', 'publico'),
  regra('GET', '/openapi.json', 'publico'),
  regra('POST', '/auth/register', 'publico'),
  regra('POST', '/auth/login', 'publico'),

  // ------------------------------------------------------------ API: auth
  regra('GET', '/auth/me', 'autenticado'),

  // ------------------------------------------------------------ API: usuários
  regra('GET|POST', '/usuarios', ADMIN),
  regra('GET|PATCH|DELETE', '/usuarios/:id', 'autenticado', 'usuario'),

  // ------------------------------------------------------------ API: catálogo
  regra('GET', '/areas', 'autenticado'),
  regra('POST', '/areas', CATALOGO),
  regra('GET', '/areas/:id', 'autenticado'),
  regra('PATCH|DELETE', '/areas/:id', CATALOGO),
  regra('GET', '/areas/:id/trilhas', 'autenticado'),

  regra('GET', '/trilhas', 'autenticado'),
  regra('POST', '/trilhas', CATALOGO),
  regra('GET', '/trilhas/:id', 'autenticado'),
  regra('PATCH|DELETE', '/trilhas/:id', CATALOGO),

  regra('GET', '/perguntas', 'autenticado'),
  regra('POST', '/perguntas', CATALOGO),
  regra('GET', '/perguntas/:id', 'autenticado'),
  regra('PATCH|DELETE', '/perguntas/:id', CATALOGO),
  regra('GET', '/perguntas/:id/alternativas', 'autenticado'),
  regra('POST', '/perguntas/:id/alternativas', CATALOGO),

  regra('GET', '/alternativas', 'autenticado'),
  regra('GET', '/alternativas/:id', 'autenticado'),
  regra('PATCH|DELETE', '/alternativas/:id', CATALOGO),
  regra('GET', '/alternativas/:id/pesos', 'autenticado'),
  regra('PUT|DELETE', '/alternativas/:id/pesos/:areaId', CATALOGO),

  // ------------------------------------------- API: gestão de perguntas (RN12/RN13)
  regra('GET|POST', '/admin/perguntas', CATALOGO),
  regra('GET|PATCH', '/admin/perguntas/:id', CATALOGO),

  // ------------------------------------------- API: trilhas do próprio usuário
  regra('GET', '/minhas-trilhas', 'autenticado'),
  regra('GET', '/minhas-trilhas/:areaId', 'autenticado'),
  regra('PUT|DELETE', '/minhas-trilhas/:areaId/favorita', 'autenticado'),
  regra('PUT|DELETE', '/trilhas/:id/progresso', 'autenticado'),

  // ------------------------------------------------------ API: avaliações
  regra('GET', '/avaliacoes/questionario', AVALIACOES),
  regra('GET|POST', '/avaliacoes', AVALIACOES),
  regra('PATCH', '/avaliacoes/:id', ADMIN),
  regra('GET|DELETE', '/avaliacoes/:id', AVALIACOES, 'avaliacao'),
  regra('GET', '/avaliacoes/:id/relatorio', AVALIACOES, 'avaliacao'),
  regra('GET|POST|PUT', '/avaliacoes/:id/respostas', AVALIACOES, 'avaliacao'),
  regra(
    'GET|POST|PUT|DELETE',
    '/avaliacoes/:id/resultados',
    AVALIACOES,
    'avaliacao',
  ),
  regra('GET|PATCH|DELETE', '/respostas/:id', AVALIACOES, 'resposta'),
];

/** Encontra a regra de uma requisição (HEAD é tratado como GET). */
export function encontrarRegra(
  metodo: string,
  caminho: string,
): RegraAcesso | undefined {
  const m = metodo.toUpperCase() === 'HEAD' ? 'GET' : metodo.toUpperCase();
  return REGRAS.find((r) => r.metodos.includes(m) && r.padrao.test(caminho));
}

/** Verdadeiro se o perfil pode usar a regra (a regra não é pública). */
export function perfilPermitido(regra: RegraAcesso, perfil: PerfilUsuario) {
  return regra.acesso === 'autenticado'
    ? true
    : regra.acesso !== 'publico' && regra.acesso.includes(perfil);
}

/**
 * Caminho real da requisição, sem query string. Usa `originalUrl` porque
 * dentro de um middleware registrado pelo Nest `req.path`/`req.url` pode vir
 * relativo ao ponto de montagem.
 */
export function caminhoDe(req: { originalUrl?: string; url: string }): string {
  return (req.originalUrl ?? req.url).split('?')[0];
}
