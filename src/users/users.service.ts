import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { PublicUser } from './user.entity.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 8;
const MAX_NAME_LENGTH = 120;
const SALT_ROUNDS = 10;
// Hash "morto" usado apenas para comparar contra ele quando o e-mail não
// existe, mantendo o tempo de resposta parecido com o de um e-mail válido
// (evita vazar, por timing, se um e-mail está cadastrado ou não).
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy-password', SALT_ROUNDS);

type UsuarioRow = {
  id: string;
  nome: string;
  email: string;
  senhaHash: string;
  criadoEm: Date;
};

/** Repositório de usuários no PostgreSQL (tabela `usuarios`). */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async register(dto: RegisterUserDto): Promise<PublicUser> {
    const name = this.validName(dto.name);
    const email = this.validEmail(dto.email);
    this.validPassword(dto.password);

    if (await this.prisma.usuario.findUnique({ where: { email } })) {
      throw new ConflictException('Este e-mail já está cadastrado.');
    }

    const senhaHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    try {
      const row = await this.prisma.usuario.create({
        data: { nome: name, email, senhaHash },
      });
      return this.toPublicUser(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Este e-mail já está cadastrado.');
      }
      throw error;
    }
  }

  async validateCredentials(dto: LoginUserDto): Promise<PublicUser> {
    const email = dto.email?.trim().toLowerCase();
    const row = email
      ? await this.prisma.usuario.findUnique({ where: { email } })
      : null;

    const passwordMatches = await bcrypt.compare(
      dto.password ?? '',
      row?.senhaHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!row || !passwordMatches) {
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }

    return this.toPublicUser(row);
  }

  async findById(id: string): Promise<PublicUser> {
    const row = await this.prisma.usuario.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Usuário não encontrado.');
    return this.toPublicUser(row);
  }

  /** PATCH /users/me — atualiza nome, e-mail e/ou senha do próprio usuário. */
  async update(id: string, dto: UpdateUserDto): Promise<PublicUser> {
    const current = await this.prisma.usuario.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Usuário não encontrado.');

    const data: { nome?: string; email?: string; senhaHash?: string } = {};

    if (dto.name !== undefined) data.nome = this.validName(dto.name);

    if (dto.email !== undefined) {
      const email = this.validEmail(dto.email);
      if (email !== current.email) {
        const other = await this.prisma.usuario.findUnique({ where: { email } });
        if (other) throw new ConflictException('Este e-mail já está cadastrado.');
        data.email = email;
      }
    }

    if (dto.password !== undefined && dto.password !== '') {
      this.validPassword(dto.password);
      const ok = await bcrypt.compare(dto.currentPassword ?? '', current.senhaHash);
      if (!ok) {
        // 400 (e não 401): o app trata 401 como "sessão expirada".
        throw new BadRequestException('A senha atual está incorreta.');
      }
      data.senhaHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    }

    if (Object.keys(data).length === 0) return this.toPublicUser(current);

    try {
      const row = await this.prisma.usuario.update({ where: { id }, data });
      return this.toPublicUser(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Este e-mail já está cadastrado.');
      }
      throw error;
    }
  }

  /** DELETE /users/me — exclui a conta e, em cascata, as avaliações. */
  async remove(id: string): Promise<void> {
    const result = await this.prisma.usuario.deleteMany({ where: { id } });
    if (result.count === 0) throw new NotFoundException('Usuário não encontrado.');
  }

  private validName(value: unknown): string {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name) throw new BadRequestException('O nome é obrigatório.');
    if (name.length > MAX_NAME_LENGTH) {
      throw new BadRequestException(
        `O nome deve ter no máximo ${MAX_NAME_LENGTH} caracteres.`,
      );
    }
    return name;
  }

  private validEmail(value: unknown): string {
    const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (!email || !EMAIL_REGEX.test(email)) {
      throw new BadRequestException('Informe um e-mail válido.');
    }
    return email;
  }

  private validPassword(value: unknown): void {
    if (typeof value !== 'string' || value.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestException(
        `A senha deve ter ao menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      );
    }
  }

  private toPublicUser(row: UsuarioRow): PublicUser {
    return {
      id: row.id,
      name: row.nome,
      email: row.email,
      createdAt: row.criadoEm,
    };
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'P2002'
  );
}
