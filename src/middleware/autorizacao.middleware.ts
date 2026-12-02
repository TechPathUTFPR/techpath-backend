import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Escopo, RequisicaoApp } from '../auth/perfil.js';
import { negarAcesso } from './negar-acesso.js';
import {
  caminhoDe,
  encontrarRegra,
  perfilPermitido,
  TipoDono,
} from './regras-acesso.js';

/** Primeiro parâmetro de id na URL: /recurso/:id/... */
function idDoCaminho(caminho: string) {
  return caminho.split('/').filter(Boolean)[1];
}

/**
 * MIDDLEWARE 2/2 — AUTORIZAÇÃO ("o que você pode fazer?").
 *
 * Executa depois da autenticação e concentra TODAS as validações de
 * permissão do sistema:
 *   1. perfil permitido para a rota (tabela em regras-acesso.ts);
 *   2. dono do recurso (usuário / avaliação / resposta);
 *   3. regras de campo (só ADMIN muda perfil ou cria avaliação para outro);
 *   4. escopo de dados (USUARIO só vê o que é seu e perguntas ativas).
 */
@Injectable()
export class AutorizacaoMiddleware implements NestMiddleware {
  constructor(private readonly prisma: PrismaService) {}

  async use(req: RequisicaoApp, res: Response, next: NextFunction) {
    if (req.method === 'OPTIONS') return next();

    const caminho = caminhoDe(req);
    const regra = encontrarRegra(req.method, caminho);
    const usuario = req.usuario;

    // Rota pública (a autenticação já barrou rotas sem regra).
    if (!regra || regra.acesso === 'publico') return next();

    const negar = (status: 403 | 404, mensagem: string) =>
      negarAcesso(res, { status, mensagem, usuario });

    if (!usuario) {
      return negarAcesso(res, {
        status: 401,
        mensagem: 'Autenticação necessária.',
      });
    }

    // 1) Perfil
    if (!perfilPermitido(regra, usuario.perfil)) {
      return negar(
        403,
        'Seu perfil não tem permissão para acessar este recurso.',
      );
    }

    const admin = usuario.perfil === 'ADMIN';
    const body = (req.body ?? {}) as Record<string, unknown>;

    // 2) Dono do recurso (ADMIN passa direto)
    if (regra.dono && !admin) {
      const id = idDoCaminho(caminho);
      const ehDono = await this.ehDono(regra.dono, id, usuario.id);
      if (!ehDono) {
        return regra.dono === 'usuario'
          ? negar(403, 'Você só pode acessar os seus próprios dados.')
          : negar(404, 'Recurso não encontrado.'); // não revela que existe
      }
    }

    // 3) Regras de campo (evitam escalonamento de privilégio)
    if (!admin) {
      const alteraUsuario =
        /^\/usuarios\/[^/]+\/?$/.test(caminho) &&
        ['PATCH', 'POST'].includes(req.method);
      if (alteraUsuario && body.perfil !== undefined) {
        return negar(403, 'Apenas um ADMIN pode alterar o perfil.');
      }

      const criaAvaliacao =
        /^\/avaliacoes\/?$/.test(caminho) && req.method === 'POST';
      if (
        criaAvaliacao &&
        body.usuarioId !== undefined &&
        body.usuarioId !== usuario.id
      ) {
        return negar(
          403,
          'Apenas um ADMIN pode criar avaliação para outro usuário.',
        );
      }
    }

    // 4) Escopo de dados lido pelos services
    const escopo: Escopo = {
      restringirAoUsuarioId: admin ? undefined : usuario.id,
      apenasAtivas: usuario.perfil === 'USUARIO',
    };
    req.escopo = escopo;

    next();
  }

  private async ehDono(
    tipo: TipoDono,
    id: string | undefined,
    usuarioId: string,
  ): Promise<boolean> {
    if (!id) return false;

    if (tipo === 'usuario') return id === usuarioId;

    if (tipo === 'avaliacao') {
      const avaliacao = await this.prisma.avaliacao.findUnique({
        where: { id },
        select: { usuarioId: true },
      });
      return avaliacao?.usuarioId === usuarioId;
    }

    const resposta = await this.prisma.resposta.findUnique({
      where: { id },
      select: { avaliacao: { select: { usuarioId: true } } },
    });
    return resposta?.avaliacao.usuarioId === usuarioId;
  }
}
