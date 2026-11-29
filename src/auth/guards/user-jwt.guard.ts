import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard.js';

/** Usuário autenticado anexado à requisição pelo JwtStrategy. */
export interface AuthenticatedUser {
  sub: string;
  email: string;
  role: 'user';
}

/**
 * Exige um token JWT válido **de usuário** (role "user" e `sub`). Tokens do
 * administrador não acessam dados de usuário.
 */
@Injectable()
export class UserJwtGuard extends JwtAuthGuard {
  handleRequest<TUser = AuthenticatedUser>(
    err: unknown,
    user: unknown,
  ): TUser {
    const payload = user as Partial<AuthenticatedUser> | false | null;
    if (err || !payload || payload.role !== 'user' || !payload.sub) {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }
    return payload as TUser;
  }
}
