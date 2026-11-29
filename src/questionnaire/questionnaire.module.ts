import { Module } from '@nestjs/common';
import { QuestionnaireSeedService } from './questionnaire-seed.service.js';

@Module({
  providers: [QuestionnaireSeedService],
  exports: [QuestionnaireSeedService],
})
export class QuestionnaireModule {}
