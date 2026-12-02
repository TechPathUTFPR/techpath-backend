import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Validador } from '../common/validation.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { JwtPayload, PerfilUsuario } from './perfil.js';

export interface UsuarioParaToken {
  id: string;
  email: string;
  perfil: PerfilUsuario;
}

const EXPIRACAO_PADRAO_SEGUNDOS = 3600;

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly usuariosService: UsuariosService,
  ) {}

  async registrar(body: unknown) {
    const usuario = await this.usuariosService.cadastrar(body);
    return this.respostaComToken(usuario);
  }

  async login(body: unknown) {
    const v = new Validador(body);
    const email = v.email();
    const senha = v.texto('senha', { max: 72 });
    v.lancarSeInvalido();

    const usuario = await this.usuariosService.validarCredenciais(
      email!,
      senha!,
    );
    return this.respostaComToken(usuario);
  }

  private async respostaComToken(usuario: UsuarioParaToken) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new InternalServerErrorException(
        'Autenticação não configurada (JWT_SECRET ausente).',
      );
    }

    const expiresIn =
      Number(process.env.JWT_EXPIRES_IN_SECONDS) || EXPIRACAO_PADRAO_SEGUNDOS;

    const payload: JwtPayload = {
      sub: usuario.id,
      email: usuario.email,
      perfil: usuario.perfil,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret,
      expiresIn,
    });

    return { accessToken, tokenType: 'Bearer', expiresIn, usuario };
  }
}
