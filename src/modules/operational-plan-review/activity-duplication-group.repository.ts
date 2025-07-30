import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, literal } from 'sequelize';
import { EActivityDuplicateStatus } from '@modules/operational-plan-review/enums/activity-duplicate-stage.enum';
import { ActivityDuplicationGroup } from '@common/database/models/activity-duplication-group.model';

@Injectable()
export class ActivityDuplicationGroupRepository extends PostgresAbstractRepository<ActivityDuplicationGroup> {
  constructor(
    @InjectModel(OperationalPlanReview)
    private readonly activityDuplicationGroupModel: typeof ActivityDuplicationGroup,
  ) {
    super(activityDuplicationGroupModel);
  }

  async deleteByDocumentId(documentId: string): Promise<void> {
    await this.activityDuplicationGroupModel.destroy({
      where: {
        documentId,
        reviewStage: {
          [Op.or]: [
            { reviewStage: EActivityDuplicateStatus.PENDING },
            { reviewStage: EActivityDuplicateStatus.RESOLVED },
          ],
        },
      },
    });
  }

  async findGroupsByDocument(
    documentId: string,
  ): Promise<ActivityDuplicationGroup[]> {
    return this.activityDuplicationGroupModel.findAll({
      where: { status: EActivityDuplicateStatus.PENDING, documentId },
    });
  }

  async findAllRelatedDuplicates(
    groupIds: number[],
  ): Promise<ActivityDuplicationGroup[]> {
    return this.activityDuplicationGroupModel.findAll({
      where: {
        activityDuplicateId: {
          [Op.in]: groupIds,
        },
      },
    });
  }

  async findRelativeDuplicateGroup(
    documentId: string,
  ): Promise<ActivityDuplicationGroup[]> {
    return this.activityDuplicationGroupModel.findAll({
      where: {
        activityDuplicateId: {
          [Op.eq]: literal(`(
          SELECT "activityDuplicateId"
          FROM "activity_duplication_group"
          WHERE "documentId" = '${documentId}'
          LIMIT 1
        )`),
        },
      },
    });
  }
}
