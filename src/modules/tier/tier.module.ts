import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Tier } from '@common/database/models/tier.model';
import { TierOrganizationalLevel } from '@common/database/models/tier-organizational-level.model';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { ObjectiveModule } from '@modules/objective/objective.module';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';
import { UserModule } from '@modules/user/user.module';
import { TierRepository } from '@modules/tier/repositories/tier.repository';
import { TierService } from '@modules/tier/tier.service';
import { TierController } from '@modules/tier/tier.controller';

/**
 * Managed Tiers (AOP-1234). A leaf module: it consumes ObjectiveService +
 * OperationPlanService (for linkage/usage) but nothing imports it back, so no
 * `forwardRef` cycle. `UserModule` supplies `UserRepository` so the
 * `OktaAuthGuard` on the controller's `@CheckPermission` routes resolves.
 */
@Module({
  imports: [
    SequelizeModule.forFeature([
      Tier,
      TierOrganizationalLevel,
      AssessmentLevel,
    ]),
    ObjectiveModule,
    OperationPlanModule,
    UserModule,
  ],
  providers: [TierRepository, TierService],
  controllers: [TierController],
  exports: [TierService],
})
export class TierModule {}
