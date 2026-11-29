import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import {
  type AuthenticatedUser,
  UserJwtGuard,
} from '../auth/guards/user-jwt.guard.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';
import { UsersAuthService } from './users-auth.service.js';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly usersAuthService: UsersAuthService,
  ) {}

  /** Cadastro de um novo usuário (estudante/profissional). */
  @Post('register')
  async register(@Body() registerUserDto: RegisterUserDto) {
    const user = await this.usersService.register(registerUserDto);
    const accessToken = await this.usersAuthService.signToken(user);

    return { accessToken, user };
  }

  /** Login de um usuário já cadastrado, para acessar o questionário. */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginUserDto: LoginUserDto) {
    const user = await this.usersService.validateCredentials(loginUserDto);
    const accessToken = await this.usersAuthService.signToken(user);

    return { accessToken, user };
  }

  /** Dados do usuário logado (valida a sessão salva no app). */
  @Get('me')
  @UseGuards(UserJwtGuard)
  me(@CurrentUser() auth: AuthenticatedUser) {
    return this.usersService.findById(auth.sub);
  }

  /**
   * Edita o próprio cadastro. Se o e-mail mudar, devolve um token novo (o
   * token antigo carrega o e-mail antigo nas claims).
   */
  @Patch('me')
  @UseGuards(UserJwtGuard)
  async update(
    @CurrentUser() auth: AuthenticatedUser,
    @Body() dto: UpdateUserDto,
  ) {
    const user = await this.usersService.update(auth.sub, dto ?? {});
    const accessToken = await this.usersAuthService.signToken(user);
    return { accessToken, user };
  }

  /** Exclui a própria conta e todas as avaliações dela. */
  @Delete('me')
  @UseGuards(UserJwtGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() auth: AuthenticatedUser) {
    await this.usersService.remove(auth.sub);
  }
}
