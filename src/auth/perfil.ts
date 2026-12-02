import type { Request } from 'express';

/** Perfis de acesso (espelham o enum Perfil do Prisma). */
export const PERFIS = ['ADMIN', 'EDITOR', 'USUARIO'] as const;
export type PerfilUsuario = (typeof PERFIS)[number];

/** Dados do usuário autenticado, anexados à requisição pelo middleware. */
export interface UsuarioAutenticado {
  id: string;
  email: string;
  perfil: PerfilUsuario;
}

export interface JwtPayload {
  sub: string;
  email: string;
  perfil: PerfilUsuario;
}

/**
 * Restrições de dados calculadas pelo middleware de autorização a partir do
 * perfil. Os services apenas aplicam o filtro; quem decide é o middleware.
 */
export interface Escopo {
  /** Quando definido, o solicitante só enxerga registros desse usuário. */
  restringirAoUsuarioId?: string;
  /** Quando true, o solicitante só enxerga perguntas ativas. */
  apenasAtivas: boolean;
}

/** Requisição Express enriquecida pelos middlewares. */
export interface RequisicaoApp extends Request {
  usuario?: UsuarioAutenticado;
  escopo?: Escopo;
}
