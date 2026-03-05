import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ObjectiveRepository } from '@modules/objective/repositories/objective.repository';
import { Objective } from '@common/database/models/objective.model';
import { ObjectiveEdge } from '@common/database/models/objective-edge.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';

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
  ],
  providers: [ObjectiveRepository],
  exports: [ObjectiveRepository],
})
export class ObjectiveDataModule {}
