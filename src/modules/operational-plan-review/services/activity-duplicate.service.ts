import { Injectable } from '@nestjs/common';
import {
  CompleteDuplicateActivityInfo,
  DuplicateActivityInfo,
  DuplicateActivityPlanInfo,
  DuplicateCheckResponse,
} from '../types/activity-duplicate.types';
import { ActivityDuplicationGroupRepository } from '@modules/operational-plan-review/activity-duplication-group.repository';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ActivityDuplicateDetectionService } from '@modules/operational-plan-review/services/activity-duplicate-detection.service';
import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';
import { Types } from 'mongoose';
import { Unit } from '@common/database/schemas/unit.schema';
import { Activity } from '@common/database/schemas/activity.schema';
import { Programme } from '@common/database/schemas/programme.schema';
import { Initiative } from '@common/database/schemas/initiative.schema';
import { Department } from '@common/database/schemas/department.schema';

@Injectable()
export class ActivityDuplicateService {
  constructor(
    private readonly activityDuplicationGroupRepository: ActivityDuplicationGroupRepository,
    private readonly activityDuplicateDetectionService: ActivityDuplicateDetectionService,
    private readonly operationPlanRepository: OperationPlanRepository,
    private logger: AppLogger,
  ) {}

  async countRelativeOpDuplicates(documentId: string): Promise<number> {
    let duplicatesRecordCount: number =
      await this.activityDuplicationGroupRepository.findAndCountRelativeDuplicates(
        documentId,
      );
    if (duplicatesRecordCount <= 1) {
      return 0;
    }
    return --duplicatesRecordCount;
  }

  async findAllDuplicatesByDocument(
    documentId: string,
  ): Promise<DuplicateCheckResponse> {
    const directDuplicatedActivityRecords =
      await this.activityDuplicationGroupRepository.findGroupsByDocument(
        documentId,
      );

    if (
      !directDuplicatedActivityRecords ||
      directDuplicatedActivityRecords?.length === 0
    ) {
      // If no pre-recorded duplicates found, we will check across all activities
      return this.activityDuplicateDetectionService.findDuplicateActivities(
        documentId,
      );
    }

    const commonGroupIds = directDuplicatedActivityRecords.map(
      (activityRecord) => activityRecord.activityDuplicateId,
    );
    const mainOpStepIds = directDuplicatedActivityRecords.map(
      (activityRecord) => activityRecord.stepId,
    );

    const allRelatedDuplicates =
      await this.activityDuplicationGroupRepository.findAllRelatedDuplicates({
        commonGroupIds,
        mainOpStepIds,
      });

    if (!allRelatedDuplicates || allRelatedDuplicates?.length === 0) {
      this.logger.error(
        'Failed to fetch activityDuplicationGroup by groupIds',
        {
          commonGroupIds,
          documentId,
        },
      );

      return {
        rows: [],
        count: 0,
      };
    }

    const relatedDuplicatesIds = allRelatedDuplicates.map(
      (relatedDuplicate) => relatedDuplicate.stepId,
    );

    const preparedDuplicates: Array<{
      _id: number;
      opplanInfo: {
        id: string;
        name: string;
        entityType: string;
      };
      stepsToParse: Array<{
        type: string;
        budget: number;
        description: string;
        item: {
          id: number;
        };
        manpower: Array<{
          id: string;
          firstName: string;
          lastName: string;
          jobTitle: Array<{
            id: string;
            shortName: string;
          }> | null;
        }> | null;
        outcomes: string;
        timeline: number;
        tracking: string;
      }>;
      keyActivityName: string;
      keyActivityId: number;
    }> =
      await this.operationPlanRepository.findStepsByDescriptions(
        relatedDuplicatesIds,
      );

    const duplicates: CompleteDuplicateActivityInfo[] = [];

    preparedDuplicates.map((fetchedDuplicate) => {
      const description = fetchedDuplicate.stepsToParse.find(
        ({ item }) => item.id === fetchedDuplicate._id,
      ).description;

      const stepInfo: DuplicateActivityInfo = {
        id: fetchedDuplicate._id,
        description,
        keyActivityName: fetchedDuplicate.keyActivityName,
        keyActivityId: fetchedDuplicate.keyActivityId,
      };

      const opPlan: DuplicateActivityPlanInfo = {
        id: fetchedDuplicate.opplanInfo.id,
        name: fetchedDuplicate.opplanInfo.name,
        entityType: fetchedDuplicate.opplanInfo.entityType,
      };

      duplicates.push({
        ...stepInfo,
        opPlan,
      });
    });

    return {
      rows: duplicates,
      count: duplicates.length,
    };
  }

  async getActivityDuplicateCounts(
    documentId: string,
  ): Promise<Record<number, number>> {
    try {
      return await this.activityDuplicationGroupRepository.findAllActivityDuplicateCounts(
        documentId,
      );
    } catch (error) {
      this.logger.error('Failed to fetch activity duplicate counts', {
        documentId,
        error,
      });
      return {};
    }
  }

  async markActivitiesWithDuplicateCounts(
    entities: Types.Array<
      Unit | Activity | Programme | Initiative | Department
    >,
    documentId: string,
  ): Promise<
    Types.Array<Unit | Activity | Programme | Initiative | Department>
  > {
    try {
      const duplicateCounts = await this.getActivityDuplicateCounts(documentId);

      if (!duplicateCounts || Object.keys(duplicateCounts).length === 0) {
        return entities;
      }

      const markEntity = (entity) => {
        // Check specifically for STEP and ACTIVITY entities and match by their stepId
        if (entity?.type === 'STEP' && entity?.item && entity?.item?.id) {
          const stepId = entity?.item.id;
          // Set duplicatedActivitiesCount to the number of duplicates (if any) or 0
          entity.duplicatedActivitiesCount = duplicateCounts[stepId]
            ? duplicateCounts[stepId]
            : 0;
        } else if (
          entity?.type === EOperationPlanSubsectionEntityType.ACTIVITY &&
          entity?.children &&
          Array.isArray(entity?.children)
        ) {
          // Recursively process children
          entity.children = entity.children.map((child) => markEntity(child));
        }

        return entity;
      };

      return entities.map((entity) => markEntity(entity)) as Types.Array<
        Unit | Activity | Programme | Initiative | Department
      >;
    } catch (error) {
      this.logger.error('Failed to mark steps with duplicate counts', {
        documentId,
        error,
      });
      return entities;
    }
  }
}
