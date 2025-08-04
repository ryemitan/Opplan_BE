import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, literal } from 'sequelize';
import { ActivityDuplicationGroup } from '@common/database/models/activity-duplication-group.model';
import { ActivityDuplicateStatus } from '@common/enums/activity-duplicate-status.enum';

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

  async findAllRelatedDuplicates(
    groupIds: number[],
  ): Promise<ActivityDuplicationGroup[]> {
    return await this.activityDuplicationGroupModel.findAll({
      where: {
        activityDuplicateId: {
          [Op.in]: groupIds,
        },
        status: ActivityDuplicateStatus.PENDING,
      },
    });
  }

  async findAndCountRelativeDuplicates(documentId: string) {
    return await this.activityDuplicationGroupModel.count({
      where: {
        activityDuplicateId: {
          [Op.eq]: literal(`(
          SELECT "activityDuplicateId"
          FROM "activity_duplication_group"
          WHERE "documentId" = '${documentId}'
          AND "status" = '${ActivityDuplicateStatus.PENDING}'
          LIMIT 1
        )`),
        },
        status: ActivityDuplicateStatus.PENDING,
      },
    });
  }

  // async findAndCountRelativeDuplicatesByActivity(ownDocumentId: string) {
  //   return await this.activityDuplicationGroupModel.count({
  //     where: {
  //       activityDuplicateId: {
  //         [Op.in]: literal(`(
  //         SELECT DISTINCT "activityDuplicateId"
  //         FROM "activity_duplication_group"
  //         WHERE "documentId" != '${ownDocumentId}'
  //         AND "status" = '${ActivityDuplicateStatus.PENDING}'
  //       )`),
  //       },
  //       status: ActivityDuplicateStatus.PENDING,
  //     },
  //   });
  // }

  async findAllActivityDuplicateCounts(
    documentId: string,
  ): Promise<Record<number, number>> {
    const result = await this.activityDuplicationGroupModel.findAll({
      attributes: [
        'stepId',
        [literal('COUNT(DISTINCT "activityDuplicateId")'), 'duplicateCount'],
      ],
      where: {
        documentId,
        status: ActivityDuplicateStatus.PENDING,
      },
      group: ['stepId'],
      raw: true,
    });
    return result.reduce((acc, item: any) => {
      acc[item.stepId] = parseInt(item.duplicateCount);
      return acc;
    }, {});
  }
}
