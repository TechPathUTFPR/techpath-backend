import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { AuthService } from './auth.service.js';
import { UsuarioAtual } from './decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from './perfil.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usuariosService: UsuariosService,
  ) {}

  /** Cadastro público: cria um usuário com perfil USUARIO e já devolve o token. */
  @Post('register')
  registrar(@Body() body: unknown) {
    return this.authService.registrar(body);
  }
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: unknown) {
    return this.authService.login(body);
  }

  /** Dados do usuário dono do token. */
  @Get('me')
  me(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.usuariosService.buscar(usuario.id);
  }
}
