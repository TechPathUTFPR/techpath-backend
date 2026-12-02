import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AlternativasModule } from './alternativas/alternativas.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AreasModule } from './areas/areas.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AvaliacoesModule } from './avaliacoes/avaliacoes.module.js';
import { PrismaExceptionFilter } from './common/prisma-exception.filter.js';
import { DocsController } from './docs/docs.controller.js';
import { AutenticacaoMiddleware } from './middleware/autenticacao.middleware.js';
import { AutorizacaoMiddleware } from './middleware/autorizacao.middleware.js';
import { PerguntasModule } from './perguntas/perguntas.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SeedService } from './seed/seed.service.js';
import { TrilhasModule } from './trilhas/trilhas.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';
import { AdminModule } from './admin/admin.module.js';
import { MinhasTrilhasModule } from './minhas-trilhas/minhas-trilhas.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    UsuariosModule,
    AreasModule,
    TrilhasModule,
    PerguntasModule,
    AlternativasModule,
    AvaliacoesModule,
    AdminModule,
    MinhasTrilhasModule,
  ],
  controllers: [AppController, DocsController],
  providers: [
    AppService,
    SeedService,
    { provide: APP_FILTER, useClass: PrismaExceptionFilter },
  ],
})
export class AppModule implements NestModule {
  /**
   * Middlewares globais, na ordem: 1) autenticação, 2) autorização.
   * Eles cobrem toda a API REST (negado por padrão).
   */
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(AutenticacaoMiddleware, AutorizacaoMiddleware)
      .forRoutes({ path: '{*splat}', method: RequestMethod.ALL });
  }
}
