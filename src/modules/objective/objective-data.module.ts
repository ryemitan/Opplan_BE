import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ObjectiveRepository } from '@modules/objective/repositories/objective.repository';
import { Objective } from '@common/database/models/objective.model';
import { ObjectiveEdge } from '@common/database/models/objective-edge.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';

// This module was created as a temporary solution for circular DI when importing objectiveRepository into departementRepository.
// @TODO: Possibly refactor to use token injection instead of module imports to avoid circular dependencies.

@Module({
  imports: [
    SequelizeModule.forFeature([
      Objective,
      ObjectiveEdge,
      ObjectiveToDepartment,
      ObjectiveToDivision,
    ]),
    // AOP-1234 Phase 4: ObjectiveRepository injects ObjectiveTierResolver for
    // org-level list read-scoping. Acyclic: AssessmentLevelModule imports only
    // UserModule, which reaches neither this module nor DepartmentModule.
    AssessmentLevelModule,
  ],
  providers: [ObjectiveRepository],
  exports: [ObjectiveRepository],
})
export class ObjectiveDataModule {}
