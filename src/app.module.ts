import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { AvaliacoesModule } from './avaliacoes/avaliacoes.module.js';
import { IaModule } from './ia/ia.module.js';
import { QuestionnaireModule } from './questionnaire/questionnaire.module.js';
import { UsersModule } from './users/users.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    PrismaModule,
    QuestionnaireModule,
    AuthModule,
    UsersModule,
    AvaliacoesModule,
    IaModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
