import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';
import { AssessmentLevelController } from '@modules/assessment-level/assessment-level.controller';
import { ObjectiveTierResolver } from '@modules/assessment-level/objective-tier.resolver';
import { UserModule } from '@modules/user/user.module';

/**
 * Owns the `assessment_level` table and — since AOP-6922 — the
 * `ObjectiveTierResolver` that maps an objective tier id to its managed Tier's
 * organizational levels and hierarchy rung.
 *
 * Keep this module's imports dependency-light. It is imported by
 * `ObjectiveModule`, while `TierModule` imports `ObjectiveModule`; importing
 * either from here would close a cycle.
 */
@Module({
  imports: [SequelizeModule.forFeature([AssessmentLevel]), UserModule],
  providers: [
    AssessmentLevelService,
    AssessmentLevelRepository,
    ObjectiveTierResolver,
  ],
  controllers: [AssessmentLevelController],
  exports: [AssessmentLevelService, ObjectiveTierResolver],
})
export class AssessmentLevelModule {}
