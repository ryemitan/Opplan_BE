import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, literal } from 'sequelize';
import { ActivityDuplicationGroup } from '@common/database/models/activity-duplication-group.model';
import { ActivityDuplicateStatus } from '@common/enums/activity-duplicate-status.enum';
import { ActivityDuplicateService } from '@modules/operational-plan-review/services/activity-duplicate.service';

@Injectable()
export class ActivityDuplicationGroupRepository extends PostgresAbstractRepository<ActivityDuplicationGroup> {
  constructor(
    @InjectModel(ActivityDuplicationGroup)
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
            { reviewStage: ActivityDuplicateStatus.PENDING },
            { reviewStage: ActivityDuplicateStatus.RESOLVED },
          ],
        },
      },
    });
  }

  async findGroupsByDocument(
    documentId: string,
  ): Promise<ActivityDuplicationGroup[]> {
    return await this.activityDuplicationGroupModel.findAll({
      where: { status: ActivityDuplicateStatus.PENDING, documentId },
    });
  }

  async findByStepId(stepId: number): Promise<ActivityDuplicationGroup> {
    return await this.activityDuplicationGroupModel.findOne({
      where: { status: ActivityDuplicateStatus.PENDING, stepId },
    });
  }

  async findDuplicatesByStepId(
    stepId: number,
  ): Promise<ActivityDuplicationGroup[]> {
    return await this.activityDuplicationGroupModel.findAll({
      where: {
        status: ActivityDuplicateStatus.PENDING,
        activityDuplicateId: {
          [Op.in]: literal(
            `(SELECT "activityDuplicateId"
                  FROM "activity_duplication_group"
                    WHERE "status" = '${ActivityDuplicateStatus.PENDING}'
                    AND "stepId" = '${stepId}'
                  LIMIT 1)`,
          ),
        },
        stepId: {
          [Op.ne]: stepId,
        },
      },
    });
  }

  async findAllRelatedDuplicates({
    commonGroupIds,
    mainOpStepIds,
  }: {
    commonGroupIds: number[];
    mainOpStepIds: number[];
  }): Promise<ActivityDuplicationGroup[]> {
    return await this.activityDuplicationGroupModel.findAll({
      where: {
        activityDuplicateId: {
          [Op.in]: commonGroupIds,
        },
        stepId: {
          [Op.notIn]: mainOpStepIds,
        },
        status: ActivityDuplicateStatus.PENDING,
      },
    });
  }

  async findProcessedDuplicates({
    commonGroupIds,
    mainOpStepIds,
  }: {
    commonGroupIds: number[];
    mainOpStepIds: number[];
  }): Promise<ActivityDuplicationGroup[]> {
    return await this.activityDuplicationGroupModel.findAll({
      where: {
        activityDuplicateId: {
          [Op.in]: commonGroupIds,
        },
        stepId: {
          [Op.notIn]: mainOpStepIds,
        },
        status: {
          [Op.ne]: ActivityDuplicateStatus.PENDING,
        },
      },
    });
  }

  async findAllActivityDuplicateCounts(
    documentId: string,
  ): Promise<Record<number, number>> {
    const allDuplicatesByDoc = await this.findGroupsByDocument(documentId);

    const result = await Promise.all(
      allDuplicatesByDoc.map(async (activityRecord) => {
        const duplicateCount = await this.activityDuplicationGroupModel.count({
          where: {
            activityDuplicateId: activityRecord.activityDuplicateId,
            status: ActivityDuplicateStatus.PENDING,
            stepId: {
              [Op.notIn]: allDuplicatesByDoc.map((record) => record.stepId),
            },
          },
        });
        return {
          duplicateCount: duplicateCount,
          stepId: activityRecord.stepId,
        };
      }),
    );

    return result.reduce((acc, item: any) => {
      acc[item.stepId] = parseInt(item.duplicateCount);
      return acc;
    }, {});
  }
}
