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

@Injectable()
export class ActivityDuplicateService {
  constructor(
    private readonly activityDuplicationGroupRepository: ActivityDuplicationGroupRepository,
    private readonly activityDuplicateRepository: ActivityDuplicateRepository,
    private readonly operationPlanRepository: OperationPlanRepository,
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

    const groupIds = directDuplicatedActivityRecordsByDocument.map(
      (activityRecord) => activityRecord.activityDuplicateId,
    );

    const allRelatedDuplicates =
      await this.activityDuplicationGroupRepository.findAllRelatedDuplicates(
        groupIds,
      );

    const duplicatedGroups = await this.activityDuplicateRepository.findAll({
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error
      where: {
        id: {
          $in: groupIds,
        },
      },
    });

    const duplicatedPhrases = duplicatedGroups.map(
      ({ stepDescription }) => stepDescription,
    );

    const preparedDuplicates: Array<{
      _id: string;
      opplanInfo: {
        id: string;
        name: string;
        entityType: string;
      };
      stepInfo: {
        id: number;
        description: string;
        keyActivityName: string;
        keyActivityId: number;
      };
      entityId: number;
      title: string;
    }> =
      await this.operationPlanRepository.findStepsByDescriptions(
        duplicatedPhrases,
      );

    const duplicates: CompleteDuplicateActivityInfo[] = [];

    preparedDuplicates.map((fetchedDuplicate) => {
      const stepInfo: DuplicateActivityInfo = {
        id: fetchedDuplicate.stepInfo.id,
        name: fetchedDuplicate.stepInfo.description,
        entityType: fetchedDuplicate.opplanInfo.entityType,
      };

      const opplanInfo: DuplicateActivityPlanInfo = {
        id: fetchedDuplicate.opplanInfo.id,
        description: fetchedDuplicate.opplanInfo.name,
        keyActivityName: fetchedDuplicate.stepInfo.keyActivityName,
        keyActivityId: fetchedDuplicate.stepInfo.keyActivityId,
      };

      duplicates.push({
        stepInfo,
        opplanInfo,
        duplicationId: allRelatedDuplicates.find((relatedDuplicate) => {
          return relatedDuplicate.documentId === fetchedDuplicate.opplanInfo.id;
        }).documentId,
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
