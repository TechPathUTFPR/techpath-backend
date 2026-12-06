import type { Response } from 'express';
import type { UsuarioAutenticado } from '../auth/perfil.js';

/**
 * Resposta padronizada (JSON) para acessos negados, usada pelos middlewares:
 * { statusCode, message, error }.
 */
export function negarAcesso(
  res: Response,
  opcoes: {
    status: 401 | 403 | 404;
    mensagem: string;
    usuario?: UsuarioAutenticado;
  },
) {
  const { status, mensagem } = opcoes;
  const nomes = { 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found' };
  return res
    .status(status)
    .json({ statusCode: status, message: mensagem, error: nomes[status] });
}
