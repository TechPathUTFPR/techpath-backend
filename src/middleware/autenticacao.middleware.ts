import { Injectable, NestMiddleware } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { NextFunction, Response } from 'express';
import {
  JwtPayload,
  PERFIS,
  RequisicaoApp,
} from '../auth/perfil.js';
import { negarAcesso } from './negar-acesso.js';
import { caminhoDe, encontrarRegra } from './regras-acesso.js';

/**
 * MIDDLEWARE 1/2 — AUTENTICAÇÃO ("quem é você?").
 *
 *  Exige o header `Authorization: Bearer <token JWT>` (a API não usa cookies,
 *  o que evita CSRF). O front-end Next.js guarda o token em cookie httpOnly do
 *  próprio servidor Next e o repassa neste header.
 *
 * Também descarta, logo aqui, qualquer rota que não esteja na tabela de
 * permissões (negado por padrão).
 */
@Injectable()
export class AutenticacaoMiddleware implements NestMiddleware {
  constructor(private readonly jwtService: JwtService) {}

  async use(req: RequisicaoApp, res: Response, next: NextFunction) {
    if (req.method === 'OPTIONS') return next();

    const caminho = caminhoDe(req);
    const regra = encontrarRegra(req.method, caminho);

    if (!regra) {
      return negarAcesso(res, {
        status: 404,
        mensagem: `Rota ${req.method} ${caminho} não encontrada.`,
      });
    }

    const token = this.extrairToken(req);
    if (token) {
      try {
        const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
          secret: process.env.JWT_SECRET,
        });
        if (PERFIS.includes(payload.perfil)) {
          req.usuario = {
            id: payload.sub,
            email: payload.email,
            perfil: payload.perfil,
          };
        }
      } catch {
        // token inválido/expirado: tratado abaixo como "não autenticado"
      }
    }

    if (regra.acesso !== 'publico' && !req.usuario) {
      return negarAcesso(res, {
        status: 401,
        mensagem: token
          ? 'Token inválido ou expirado.'
          : 'Autenticação necessária.',
      });
    }

    next();
  }

  private extrairToken(req: RequisicaoApp) {
    const cabecalho = req.headers.authorization;
    if (cabecalho?.startsWith('Bearer ')) return cabecalho.slice(7).trim();
    return undefined;
  }
}
