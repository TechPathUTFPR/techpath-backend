import { Module } from '@nestjs/common';
import { MinhasTrilhasController } from './minhas-trilhas.controller.js';
import { MinhasTrilhasService } from './minhas-trilhas.service.js';

@Module({
  controllers: [MinhasTrilhasController],
  providers: [MinhasTrilhasService],
})
export class MinhasTrilhasModule {}
