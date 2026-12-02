import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

/**
 * Emite os tokens JWT (login/cadastro). A VERIFICAÇÃO do token e as regras de
 * permissão ficam nos middlewares (src/middleware), não em guards.
 */
@Module({
  imports: [JwtModule.register({}), UsuariosModule],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
