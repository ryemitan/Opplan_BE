import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { ActivityDuplicate } from '@common/database/models/activity-duplicate.model';
import { ActivityDuplicationGroup } from '@common/database/models/activity-duplication-group.model';
import { ActivityDuplicateStatus } from '@common/enums/activity-duplicate-status.enum';
import { Op } from 'sequelize';
import { ActivityStep } from '@common/database/models/activity-step.model';

interface Step {
  id: string;
  description: string;
  activityName: string;
}

@Injectable()
export class ActivityDuplicateDetectionService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    @InjectModel(ActivityDuplicate)
    private readonly activityDuplicateModel: typeof ActivityDuplicate,
    @InjectModel(ActivityDuplicationGroup)
    private readonly activityDuplicationGroupModel: typeof ActivityDuplicationGroup,
  ) {}

  async findDuplicateActivities(documentId: string) {
    const currentPlan = await this.operationPlanRepository.findOne(documentId);
    if (!currentPlan) {
      return { duplicates: [], totalDuplicates: 0 };
    }

    const otherPlans =
      await this.operationPlanRepository.findPlatformAdministratorReview(
        documentId,
      );

    const currentSteps = this.extractSteps(currentPlan);
    const duplicates = [];

    for (const otherPlan of otherPlans) {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error
      const otherSteps = this.extractSteps(otherPlan);

      for (const currentStep of currentSteps) {
        for (const otherStep of otherSteps) {
          if (
            // currentStep.activityName === otherStep.activityName &&
            currentStep.description === otherStep.description
          ) {
            // Check if this duplicate combination already exists
            let activityDuplicate = await this.activityDuplicateModel.findOne({
              where: {
                // keyActivityName: currentStep.activityName,
                stepDescription: currentStep.description,
              },
            });

            if (!activityDuplicate) {
              activityDuplicate = await this.activityDuplicateModel.create({
                // keyActivityName: currentStep.activityName,
                keyActivityName: currentStep.description,
                stepDescription: currentStep.description,
              });
            }

            // Create or update group entries for both steps
            await this.upsertDuplicationGroup(
              activityDuplicate.id,
              documentId,
              currentStep.id,
            );
            await this.upsertDuplicationGroup(
              activityDuplicate.id,
              otherPlan._id.toString(),
              otherStep.id,
            );

            duplicates.push({
              activityDuplicateId: activityDuplicate.id,
              keyActivityName: currentStep.description,
              stepDescription: currentStep.description,
              duplicateDocumentId: otherPlan._id.toString(),
              duplicateStepId: otherStep.id,
              status: ActivityDuplicateStatus.PENDING,
            });
          }
        }
      }
    }

    return {
      duplicates,
      totalDuplicates: duplicates.length,
    };
  }

  private async upsertDuplicationGroup(
    activityDuplicateId: number,
    documentId: string,
    stepId: string,
  ) {
    await this.activityDuplicationGroupModel.findOrCreate({
      where: {
        activityDuplicateId,
        documentId,
        stepId,
      },
      defaults: {
        status: ActivityDuplicateStatus.PENDING,
      },
    });
  }

  async markAsNonDuplicate(stepId: number): Promise<void> {
    await this.activityDuplicationGroupModel.update(
      { status: ActivityDuplicateStatus.RESOLVED },
      {
        where: {
          stepId,
        },
      },
    );
  }

  async markAsNonDuplicatesByOp(documentId: string): Promise<void> {
    await this.activityDuplicationGroupModel.update(
      { status: ActivityDuplicateStatus.RESOLVED },
      {
        where: {
          documentId,
        },
      },
    );
  }

  async rejectDuplicates(documentId: string): Promise<void> {
    await this.activityDuplicationGroupModel.update(
      { status: ActivityDuplicateStatus.REJECTED },
      {
        where: {
          documentId,
        },
      },
    );
  }

  private extractSteps(plan: OperationPlan): Step[] {
    const steps: Step[] = [];

    const processEntity = (entity: any, parentActivityName?: string) => {
      if (entity?.type === 'STEP' && entity?.description) {
        steps.push({
          id: entity?.item?.id,
          description: entity.description,
          activityName: parentActivityName,
        });
      }

      if (entity.type === 'ACTIVITY' && entity?.item?.name) {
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

  async getDuplicatesForDocument(documentId: string) {
    const groups = await this.activityDuplicationGroupModel.findAll({
      where: {
        documentId,
        status: {
          [Op.not]: ActivityDuplicateStatus.REJECTED,
        },
      },
      include: [
        {
          model: ActivityDuplicate,
          required: true,
        },
      ],
    });

    const result = [];
    for (const group of groups) {
      const relatedGroups = await this.activityDuplicationGroupModel.findAll({
        where: {
          activityDuplicateId: group.activityDuplicateId,
          documentId: {
            [Op.ne]: documentId,
          },
        },
        include: [
          {
            model: ActivityDuplicate,
            required: true,
          },
        ],
      });

      for (const relatedGroup of relatedGroups) {
        result.push({
          activityDuplicateId: group.activityDuplicateId,
          keyActivityName: group.activityDuplicate.keyActivityName,
          stepDescription: group.activityDuplicate.stepDescription,
          stepId: group.stepId,
          duplicateDocumentId: relatedGroup.documentId,
          duplicateStepId: relatedGroup.stepId,
          status: group.status,
        });
      }
    }

    return {
      duplicates: result,
      totalDuplicates: result.length,
    };
  }
}
