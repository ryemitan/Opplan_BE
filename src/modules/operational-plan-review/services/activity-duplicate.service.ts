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

    const allRelatedDuplicates =
      await this.activityDuplicationGroupRepository.findAllRelatedDuplicates(
        commonGroupIds,
      );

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
}
