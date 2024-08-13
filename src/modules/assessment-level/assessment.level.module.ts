import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';
import { AssessmentLevelController } from '@modules/assessment-level/assessment-level.controller';

@Module({
  imports: [SequelizeModule.forFeature([AssessmentLevel])],
  providers: [AssessmentLevelService, AssessmentLevelRepository],
  controllers: [AssessmentLevelController],
  exports: [AssessmentLevelService],
})
export class AssessmentLevelModule {}
