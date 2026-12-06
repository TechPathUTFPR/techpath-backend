import { Module } from '@nestjs/common';
import { AlternativasController } from './alternativas.controller.js';
import { AlternativasService } from './alternativas.service.js';

@Module({
  controllers: [AlternativasController],
  providers: [AlternativasService],
  exports: [AlternativasService],
})
export class AlternativasModule {}
