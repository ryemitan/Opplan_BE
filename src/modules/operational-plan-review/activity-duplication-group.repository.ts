import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, literal, Transaction } from 'sequelize';
import { ActivityDuplicationGroup } from '@common/database/models/activity-duplication-group.model';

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
      where: { documentId },
    });
  }

  async findGroupsByDocument(
    documentId: string,
  ): Promise<ActivityDuplicationGroup[]> {
    return await this.activityDuplicationGroupModel.findAll({
      where: { isResolved: false, documentId },
    });
  }

  async findByStepId({
    stepId,
    showNotResolved = false,
  }: {
    stepId: number;
    showNotResolved?: boolean;
  }): Promise<ActivityDuplicationGroup> {
    return await this.activityDuplicationGroupModel.findOne({
      where: {
        isResolved: showNotResolved,
        stepId,
      },
    });
  }

  async findDuplicatesByStepId(
    stepId: number,
    showResolved?: boolean,
  ): Promise<ActivityDuplicationGroup[]> {
    const whereClause = {
      activityDuplicateId: {
        [Op.in]: literal(
          `(SELECT "activityDuplicateId"
                FROM "activity_duplication_group"
                  WHERE "isResolved" = false
                  AND "stepId" = ${stepId}
                LIMIT 1)`,
        ),
      },
      stepId: {
        [Op.ne]: stepId,
      },
    };
    if (showResolved !== undefined) whereClause['isResolved'] = showResolved;
    return await this.activityDuplicationGroupModel.findAll({
      where: whereClause,
    });
  }

  async findDuplicationGroupByStepId(
    stepId: number,
  ): Promise<ActivityDuplicationGroup[]> {
    return await this.activityDuplicationGroupModel.findAll({
      where: {
        activityDuplicateId: {
          [Op.in]: literal(
            `(SELECT "activityDuplicateId"
                  FROM "activity_duplication_group"
                    WHERE "isResolved" = false
                    AND "stepId" = ${stepId}
                  LIMIT 1)`,
          ),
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
        isResolved: false,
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
        isResolved: false,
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
            isResolved: false,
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
