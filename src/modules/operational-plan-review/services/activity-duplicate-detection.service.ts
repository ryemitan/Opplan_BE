import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { ActivityDuplicate } from '@common/database/models/activity-duplicate.model';
import { ActivityDuplicationGroup } from '@common/database/models/activity-duplication-group.model';
import { Op, Transaction } from 'sequelize';
import {
  CompleteDuplicateActivityInfo,
  DuplicateCheckResponse,
} from '@modules/operational-plan-review/types/activity-duplicate.types';
import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { ActivityDuplicationGroupRepository } from '@modules/operational-plan-review/activity-duplication-group.repository';
import { logger } from 'sequelize/lib/utils/logger';

interface Step {
  id: number;
  description: string;
  activityName: string;
}

@Injectable()
export class ActivityDuplicateDetectionService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly activityDuplicationGroupRepository: ActivityDuplicationGroupRepository,
    @InjectModel(ActivityDuplicate)
    private readonly activityDuplicateModel: typeof ActivityDuplicate,
    @InjectModel(ActivityDuplicationGroup)
    private readonly activityDuplicationGroupModel: typeof ActivityDuplicationGroup,
  ) {}

  async findDuplicateActivities(
    documentId: string,
  ): Promise<DuplicateCheckResponse> {
    const currentPlan = await this.operationPlanRepository.findOne(documentId);
    if (
      !currentPlan ||
      !currentPlan.sections ||
      !currentPlan.sections['section4'] ||
      !currentPlan.sections['section4']?.entities
    ) {
      return { rows: [], count: 0 };
    }

    const otherPlans = await this.operationPlanRepository.findAllByYear(
      documentId,
      currentPlan.year,
    );

    const currentSteps = this.extractSteps(currentPlan);
    const duplicates: CompleteDuplicateActivityInfo[] = [];

    for (const otherPlan of otherPlans) {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error
      const otherSteps = this.extractSteps(otherPlan);

      for (const currentStep of currentSteps) {
        for (const otherStep of otherSteps) {
          if (
            currentStep.activityName === otherStep.activityName &&
            currentStep.description === otherStep.description
          ) {
            // Check if this duplicate combination already exists
            let activityDuplicate = await this.activityDuplicateModel.findOne({
              where: {
                keyActivityName: currentStep.activityName,
                stepDescription: currentStep.description,
              },
            });

            if (!activityDuplicate) {
              activityDuplicate = await this.activityDuplicateModel.create({
                keyActivityName: currentStep.activityName,
                stepDescription: currentStep.description,
              });
            }

            // Create or update group entries for both steps
            await this.processDuplicationGroupMatch({
              activityDuplicateId: activityDuplicate.id,
              documentId: documentId,
              stepId: currentStep.id,
            });
            await this.processDuplicationGroupMatch({
              activityDuplicateId: activityDuplicate.id,
              documentId: otherPlan._id.toString(),
              stepId: otherStep.id,
            });

            const stepInfo: CompleteDuplicateActivityInfo = {
              id: otherStep.id,
              description: currentStep.description,
              keyActivityId: activityDuplicate.id,
              keyActivityName: currentStep.activityName,
              opPlan: {
                id: otherPlan._id.toString(),
                name: otherPlan.title,
                entityType: otherPlan.entityType,
                status: otherPlan.status,
              },
            };

            duplicates.push(stepInfo);
          }
        }
      }
    }

    return {
      rows: duplicates || [],
      count: duplicates.length || 0,
    };
  }

  private async processDuplicationGroupMatch({
    activityDuplicateId,
    documentId,
    stepId,
  }: {
    activityDuplicateId: number;
    documentId: string;
    stepId: number;
  }) {
    if (!activityDuplicateId || !documentId || !stepId) {
      logger.error(
        `Error - incomplete data for duplicate check: ${{ activityDuplicateId, documentId, stepId }}`,
      );
    }

    try {
      const existedStepDuplicate =
        await this.activityDuplicationGroupModel.findOne({
          where: {
            stepId,
          },
        });

      if (!existedStepDuplicate) {
        return this.activityDuplicationGroupModel.create({
          activityDuplicateId,
          documentId,
          stepId,
        });
      } else if (
        !existedStepDuplicate?.isResolved ||
        existedStepDuplicate.activityDuplicateId !== activityDuplicateId
      ) {
        return this.activityDuplicationGroupModel.update(
          {
            isResolved: false,
            activityDuplicateId,
            documentId,
          },
          {
            where: {
              stepId,
            },
          },
        );
      } else if (
        !existedStepDuplicate?.isResolved ||
        existedStepDuplicate.activityDuplicateId === activityDuplicateId
      ) {
        return existedStepDuplicate;
      }
    } catch (error) {
      logger.error(
        `Error persisting activity duplicate for document ${documentId}: ${error.message}`,
      );
    }
  }

  private async upsertDuplicationGroup(
    activityDuplicateId: number,
    documentId: string,
    stepId: number,
  ) {
    await this.activityDuplicationGroupModel.findOrCreate({
      where: {
        activityDuplicateId,
        documentId,
        stepId,
      },
      defaults: {
        isResolved: false,
      },
    });
  }

  private handleEmptyResponses(group) {
    if (!group) {
      throw new NotFoundException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_FIND_DUPLICATE,
      );
    }
    if (group.isResolved) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.DUPLICATE_WAS_HANDLED,
      );
    }
    return group;
  }

  private async fetchOrFailStep(stepId): Promise<ActivityDuplicationGroup> {
    return await this.activityDuplicationGroupModel
      .findOne({
        where: { stepId },
      })
      .then(this.handleEmptyResponses.bind(this));
  }

  private async fetchOrFailByOp(
    documentId: string,
  ): Promise<ActivityDuplicationGroup> {
    return await this.activityDuplicationGroupModel
      .findOne({
        where: { documentId },
      })
      .then(this.handleEmptyResponses.bind(this));
  }

  async fetchDuplicateGroups(
    documentId: string,
  ): Promise<ActivityDuplicationGroup[]> {
    return await this.activityDuplicationGroupModel.findAll({
      where: { documentId },
    });
  }

  async markAsNonDuplicate(stepId: number): Promise<void> {
    await this.fetchOrFailStep(stepId);

    // check if OP is in PLATFORM_ADMINISTRATOR_REVIEW status
    const duplicationGroupRecords =
      await this.activityDuplicationGroupRepository.findDuplicationGroupByStepId(
        stepId,
      );
    const documentIds = duplicationGroupRecords.map(
      (record) => record.documentId,
    );
    const operationPlans = await this.operationPlanRepository.findAllByIdsArr(
      documentIds,
      {
        _id: 1,
        status: 1,
      },
    );
    const invalidPlans = operationPlans.filter(
      (plan) =>
        plan.status !== EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
    );
    if (invalidPlans.length > 0) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.DUPLICATE_CANNOT_BE_HANDLED_WRONG_OP_STATUS,
      );
    }

    const directDuplicatedActivityRecords =
      await this.activityDuplicationGroupRepository.findDuplicatesByStepId(
        stepId,
        false,
      );

    const relatedDuplicatesIds = directDuplicatedActivityRecords.map(
      (relatedDuplicate) => relatedDuplicate.stepId,
    );

    if (directDuplicatedActivityRecords?.length === 1) {
      await this.activityDuplicationGroupModel.update(
        { isResolved: true },
        {
          where: {
            stepId: { [Op.in]: [stepId, relatedDuplicatesIds[0]] },
          },
        },
      );
      return;
    }

    await this.activityDuplicationGroupModel.update(
      { isResolved: true },
      {
        where: {
          stepId,
        },
      },
    );
  }

  async markAsNonDuplicatesByOp(
    documentId: string,
    throwException = false,
  ): Promise<void> {
    if (throwException) await this.fetchOrFailByOp(documentId);

    await this.activityDuplicationGroupModel.update(
      { isResolved: true },
      {
        where: {
          documentId,
        },
      },
    );
  }

  async deleteDuplicatesByStepIds({
    stepIds,
    transaction,
  }: {
    stepIds: number[];
    transaction?: Transaction;
  }): Promise<void> {
    const deleteOptions: {
      where: {
        stepId: { [Op.in]: number[] };
      };
      transaction?: Transaction;
    } = {
      where: { stepId: { [Op.in]: stepIds } },
    };

    if (transaction) {
      deleteOptions.transaction = transaction;
    }

    await this.activityDuplicationGroupRepository.delete(deleteOptions);
  }

  // @TODO: Deprecated. Remove when not used.
  async deleteDuplicatesByDocumentId({
    documentId,
    transaction,
  }: {
    documentId: string;
    transaction?: Transaction;
  }): Promise<void> {
    const deleteOptions: {
      where: {
        documentId: string;
      };
      transaction?: Transaction;
    } = {
      where: {
        documentId,
      },
    };

    if (transaction) {
      deleteOptions.transaction = transaction;
    }

    await this.activityDuplicationGroupRepository.delete(deleteOptions);
  }

  // @TODO: Deprecated. Remove when not used.
  async deleteDuplicatesByOp({
    documentId,
    transaction,
  }: {
    documentId: string;
    transaction?: Transaction;
  }): Promise<void> {
    let deleteOptions: {
      where:
        | {
            documentId: string;
          }
        | {
            stepId: { [Op.in]: number[] };
          };
      transaction?: Transaction;
    };

    const subActivityDuplicationGroup =
      await this.activityDuplicationGroupRepository.findGroupsByDocument(
        documentId,
      );

    const stepIdsToDelete = [];

    //calculating one-to-one duplicates
    await Promise.all(
      subActivityDuplicationGroup.map(async (activityRecord) => {
        const duplicatedActivities =
          await this.activityDuplicationGroupModel.findAll({
            where: {
              activityDuplicateId: activityRecord.activityDuplicateId,
              isResolved: false,
              stepId: {
                [Op.notIn]: subActivityDuplicationGroup.map(
                  (record) => record.stepId,
                ),
              },
            },
          });
        if (
          duplicatedActivities?.length > 1 ||
          duplicatedActivities?.length === 0 ||
          !duplicatedActivities
        ) {
          return;
        }
        duplicatedActivities.map((oneToOneDuplicate) => {
          stepIdsToDelete.push(oneToOneDuplicate.stepId);
        });
      }),
    );

    if (stepIdsToDelete?.length > 0) {
      subActivityDuplicationGroup.map((record) =>
        stepIdsToDelete.push(record.stepId),
      );

      deleteOptions = {
        where: {
          stepId: { [Op.in]: stepIdsToDelete },
        },
      };
      if (transaction) {
        deleteOptions.transaction = transaction;
      }

      await this.activityDuplicationGroupRepository.delete(deleteOptions);
      return;
    }

    deleteOptions = {
      where: {
        documentId,
      },
    };
    if (transaction) {
      deleteOptions.transaction = transaction;
    }

    await this.activityDuplicationGroupRepository.delete(deleteOptions);
  }

  private extractSteps(plan: OperationPlan): Step[] {
    const steps: Step[] = [];

    const processEntity = (entity: any, parentActivityName?: string) => {
      if (entity?.type === 'STEP' && entity?.description && entity?.item?.id) {
        steps.push({
          id: entity?.item?.id,
          description: entity.description,
          activityName:
            parentActivityName ||
            entity?.item?.name ||
            `Unknown Activity-of-step-${entity?.item?.id}`,
        });
      }

      if (['ACTIVITY', 4].includes(entity.type) && entity?.item?.name) {
        const activityName = entity?.item?.name;
        if (entity.children) {
          entity.children.forEach((child) =>
            processEntity(child, activityName),
          );
        }
      } else if (entity.children) {
        entity.children.forEach((child) =>
          processEntity(child, parentActivityName),
        );
      }
    };

    if (plan.sections['section4']?.entities) {
      plan.sections['section4'].entities.forEach((entity) =>
        processEntity(entity),
      );
    }

    return steps;
  }

  async handleActivityNameChanges(
    documentId: string,
    previousOperationPlan: OperationPlan | null,
    currentOperationPlan: OperationPlan,
  ): Promise<void> {
    // Only process if we have a previous plan to compare with and the current plan is in PLATFORM_ADMINISTRATOR_REVIEW
    if (!previousOperationPlan) {
      return;
    }

    const previousSteps = previousOperationPlan
      ? this.extractSteps(previousOperationPlan)
      : [];
    const currentSteps = this.extractSteps(currentOperationPlan);

    // Map previous step IDs to their activity names for easy lookup
    const previousStepMap = new Map<
      number,
      { activityName: string; description: string }
    >();
    previousSteps.forEach((step) => {
      previousStepMap.set(step.id, {
        activityName: step.activityName,
        description: step.description,
      });
    });

    // Find steps where the activity name changed
    const stepIdsWithChangedNames: number[] = [];
    const transaction = await ActivityDuplicationGroup.sequelize.transaction();

    try {
      for (const currentStep of currentSteps) {
        const previousStep = previousStepMap.get(currentStep.id);

        // If this step exists in the previous plan but with a different activity name or description
        if (
          previousStep &&
          (previousStep.activityName !== currentStep.activityName ||
            previousStep.description !== currentStep.description)
        ) {
          stepIdsWithChangedNames.push(currentStep.id);

          // new flow
          // find duplication group for current step
          const duplicateGroups =
            await this.activityDuplicationGroupRepository.findDuplicatesByStepId(
              currentStep.id,
            );

          // delete current step from duplication group
          await this.activityDuplicationGroupModel.destroy({
            where: { stepId: currentStep.id },
            transaction,
          });

          // handle other duplicates in the group
          if (duplicateGroups?.length === 1) {
            // if there is only one duplicate left in the group, destroy it and ActivityDuplicate record
            const activityDuplicateId = duplicateGroups[0].activityDuplicateId;
            await this.activityDuplicationGroupModel.destroy({
              where: { activityDuplicateId: activityDuplicateId },
              transaction,
            });
            await this.activityDuplicateModel.destroy({
              where: { id: activityDuplicateId },
              transaction,
            });
          }

          // throw new Error('Testing transaction rollback');

          // old flow
          // Find and delete any duplicate records for this step
          // const duplicateGroups =
          //   await this.activityDuplicationGroupRepository.findDuplicatesByStepId(
          //     currentStep.id,
          //     true,
          //   );
          // console.log('A1. duplicateGroups:', duplicateGroups);

          // if (duplicateGroups?.length > 0) {
          //   // Get all the activityDuplicateIds to check if we need to clean up the ActivityDuplicate records
          //   const activityDuplicateIds = duplicateGroups.map(
          //     (group) => group.activityDuplicateId,
          //   );

          //   // Delete the duplicate group records for this step
          //   await this.activityDuplicationGroupModel.destroy({
          //     where: { stepId: currentStep.id },
          //     transaction,
          //   });

          //   // For each activityDuplicateId, check if there are no more references to it
          //   for (const activityDuplicateId of activityDuplicateIds) {
          //     const remainingGroupCount =
          //       await this.activityDuplicationGroupModel.count({
          //         where: { activityDuplicateId },
          //         transaction,
          //       });
          //     console.log('A2. remainingGroupCount:', remainingGroupCount);

          //     // If there are no more references, delete the ActivityDuplicate record too
          //     if (remainingGroupCount === 0) {
          //       await this.activityDuplicateModel.destroy({
          //         where: { id: activityDuplicateId },
          //         transaction,
          //       });
          //     }
          //   }
          // }
        }
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      logger.error(
        `Error handling activity name changes for document ${documentId}: ${error.message}`,
      );
      throw error;
    }
  }
}
