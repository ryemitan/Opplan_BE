import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { ActivityDuplicate } from '@common/database/models/activity-duplicate.model';

@Injectable()
export class ActivityDuplicateRepository extends PostgresAbstractRepository<ActivityDuplicate> {
  constructor(
    @InjectModel(OperationalPlanReview)
    private readonly activityDuplicateModel: typeof ActivityDuplicate,
  ) {
    super(activityDuplicateModel);
  }

  async deleteById(id: string): Promise<void> {
    await this.activityDuplicateModel.destroy({
      where: { id },
    });
  }
}
