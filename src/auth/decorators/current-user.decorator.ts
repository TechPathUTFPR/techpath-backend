import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Escopo, RequisicaoApp, UsuarioAutenticado } from '../perfil.js';

/** Injeta o usuário autenticado (definido pelo AutenticacaoMiddleware). */
export const UsuarioAtual = createParamDecorator(
  (_data: unknown, context: ExecutionContext): UsuarioAutenticado =>
    context.switchToHttp().getRequest<RequisicaoApp>().usuario!,
);

/** Injeta o escopo de dados (definido pelo AutorizacaoMiddleware). */
export const EscopoAtual = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Escopo =>
    context.switchToHttp().getRequest<RequisicaoApp>().escopo ?? {
      apenasAtivas: false,
    },
);
