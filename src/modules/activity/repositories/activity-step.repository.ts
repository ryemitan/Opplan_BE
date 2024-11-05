import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { ActivityStep } from '@common/database/models/activity-step.model';

@Injectable()
export class ActivityStepRepository extends PostgresAbstractRepository<ActivityStep> {
  constructor(
    @InjectModel(ActivityStep)
    private readonly activityStepModel: typeof ActivityStep,
  ) {
    super(activityStepModel);
  }
}
