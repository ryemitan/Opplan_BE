import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { WorkEntityStep } from '@common/database/models/work-entity-step.model';

@Injectable()
export class WorkEntityStepRepository extends PostgresAbstractRepository<WorkEntityStep> {
  constructor(
    @InjectModel(WorkEntityStep)
    private readonly workEntityStepModel: typeof WorkEntityStep,
  ) {
    super(workEntityStepModel);
  }
}
