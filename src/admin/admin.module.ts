import { Module } from '@nestjs/common';
import { AdminQuestionsController } from './questions/admin-questions.controller.js';
import { AdminQuestionsService } from './questions/admin-questions.service.js';

@Module({
  controllers: [AdminQuestionsController],
  providers: [AdminQuestionsService],
})
export class AdminModule {}
