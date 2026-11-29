/**
 * Usuário (estudante/profissional) que se cadastra e faz login para responder
 * o questionário. Persistido no PostgreSQL pela tabela `usuarios` (Prisma).
 */
export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

/** Dados do usuário seguros para retornar na API (sem o hash da senha). */
export type PublicUser = Omit<User, 'passwordHash'>;
