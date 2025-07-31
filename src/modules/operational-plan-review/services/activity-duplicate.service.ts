import { Injectable } from '@nestjs/common';
import {
  CompleteDuplicateActivityInfo,
  DuplicateActivityInfo,
  DuplicateActivityPlanInfo,
  DuplicateCheckResponse,
} from '../types/activity-duplicate.types';
import { ActivityDuplicateRepository } from '@modules/operational-plan-review/activity-duplicate.repository';
import { ActivityDuplicationGroupRepository } from '@modules/operational-plan-review/activity-duplication-group.repository';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Injectable()
export class ActivityDuplicateService {
  constructor(
    private readonly activityDuplicationGroupRepository: ActivityDuplicationGroupRepository,
    private readonly activityDuplicateRepository: ActivityDuplicateRepository,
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

  async checkDuplicates(documentId: string): Promise<DuplicateCheckResponse> {
    const directDuplicatedActivityRecordsByDocument =
      await this.activityDuplicationGroupRepository.findGroupsByDocument(
        documentId,
      );

    if (
      !directDuplicatedActivityRecordsByDocument ||
      directDuplicatedActivityRecordsByDocument.length === 0
    ) {
      return {
        duplicates: [],
        totalDuplicates: 0,
      };
    }

    const groupIds = directDuplicatedActivityRecordsByDocument.map(
      (activityRecord) => activityRecord.activityDuplicateId,
    );

    const allRelatedDuplicates =
      await this.activityDuplicationGroupRepository.findAllRelatedDuplicates(
        groupIds,
      );

    if (!allRelatedDuplicates || allRelatedDuplicates.length === 0) {
      this.logger.error(
        'Failed to fetch activityDuplicationGroup by groupIds',
        {
          groupIds,
          documentId,
        },
      );

      return {
        duplicates: [],
        totalDuplicates: 0,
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
      duplicates,
      totalDuplicates: duplicates.length,
    };
  }

  async markAsNonDuplicate(
    documentId: string,
    activityId: string,
    duplicateActivityId: string,
  ): Promise<void> {
    // Implementation for marking activities as non-duplicates
    // This might involve storing the relationship in a separate table
    // or updating metadata on the activities themselves
  }
}
