import { Global, Module } from '@nestjs/common';
import { CaslAbilityFactory } from '@common/helpers/caslAbilityFactory';
import { DepartmentModule } from '@modules/department/department.module';
import { SequelizeModule } from '@nestjs/sequelize';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';

@Global()
@Module({
  imports: [
    SequelizeModule.forFeature([ObjectiveToDepartment, ObjectiveToDivision]),
    DepartmentModule,
    // AOP-1234 Phase 4: supplies ObjectiveTierResolver (org-level → objective
    // tier-id sets) that CaslAbilityFactory scopes the objective rules by.
    AssessmentLevelModule,
  ],
  providers: [CaslAbilityFactory],
  exports: [CaslAbilityFactory],
})
export class SharedModule {}
