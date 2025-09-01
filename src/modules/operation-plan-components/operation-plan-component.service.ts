import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { Activity } from '@common/database/models/activity.model';
import { Section } from '@common/database/schemas/section.schema';
import { Objective } from '@common/database/models/objective.model';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';
import { IActivityEntity } from '@modules/operation-plan/interfaces/activity-entity.interface';
import { TWorkEntityNode } from '@modules/work-entity/interfaces/work-entity-service.interface';

@Injectable()
export class OperationPlanComponentService {
  constructor(
    @Inject(forwardRef(() => OperationPlanService))
    private readonly operationPlanService: OperationPlanService,
  ) {}

  updateActivityNamesWithCycleCheck(
    data: OperationPlan,
    activityToUpdate: Activity,
  ): Map<string, Section> {
    function recurse(entity: IActivityEntity) {
      if (entity.item && entity.item.id === activityToUpdate.id) {
        entity.item.name = activityToUpdate.name;
      }

      if (entity.children.length) {
        const modifiedChildren = [];
        for (const child of entity.children) {
          const modifiedChild = recurse(child);
          modifiedChildren.push(modifiedChild);
        }
        entity.children = modifiedChildren;
      }

      return entity;
    }

    const sectionsKeys = Object.keys(data.sections);
    for (const sectionKey of sectionsKeys) {
      if (data.sections[sectionKey].entities) {
        data.sections[sectionKey].entities = data.sections[sectionKey].entities
          .map((entity) => recurse(entity))
          .flat();
      }
    }

    return data.sections;
  }

  updateObjectiveNamesWithCycleCheck(
    data: OperationPlan,
    objectiveToUpdate: Objective,
  ): Map<string, Section> {
    const seenObjects = new WeakSet();

    function recurse(obj) {
      if (obj !== null && typeof obj === 'object') {
        if (seenObjects.has(obj)) {
          return obj;
        }
        seenObjects.add(obj);
      }

      if (obj && Array.isArray(obj)) {
        return obj.map((item) => recurse(item));
      } else if (typeof obj === 'object' && obj !== null) {
        if (typeof obj.toObject === 'function') {
          obj = obj.toObject();
        }

        if (Array.isArray(obj.objectives)) {
          obj.objectives = obj.objectives.map((objective) => {
            if (
              objective.item &&
              objective.item.id === objectiveToUpdate.id &&
              objective.item.name !== objectiveToUpdate.name
            ) {
              objective.item.name = objectiveToUpdate.name;
            }
            return objective;
          });
        }

        const updatedObj = {};
        Object.keys(obj).forEach((key) => {
          updatedObj[key] = recurse(obj[key]);
        });

        return updatedObj;
      }

      return obj;
    }

    return recurse(data.sections);
  }

  // @TODO: Refactor to WorkEntities and deprecate
  async updateOPActivity(
    activityInOP: ActivitiesToOperationPlans[],
    updatedActivity: Activity,
  ) {
    const opPlanIds = activityInOP.map(
      (activityToOP) => activityToOP.operationPlanId,
    );

    if (!opPlanIds.length) {
      return;
    }

    const OPArr = (await this.operationPlanService.findAllByIds(
      opPlanIds,
    )) as unknown as OperationPlan[];
    for (const OP of OPArr) {
      const updatedOP = this.updateActivityNamesWithCycleCheck(
        OP,
        updatedActivity,
      );

      await this.operationPlanService.updateOpAndRelatedEntity(
        OP._id as string,
        {
          ...OP,
          sections: updatedOP,
        },
        OP.changedByUser,
      );
    }
  }

  async updateOPObjective(
    objectiveInOP: ObjectivesToOperationPlans[],
    updatedObjective: Objective,
  ) {
    const opPlanIds = objectiveInOP.map(
      (objective) => objective.operationPlanId,
    );

    if (!opPlanIds.length) {
      return;
    }

    const OPArr = (await this.operationPlanService.findAllByIds(
      opPlanIds,
    )) as unknown as OperationPlan[];
    for (const OP of OPArr) {
      const updatedOP = this.updateObjectiveNamesWithCycleCheck(
        OP,
        updatedObjective,
      );

      await this.operationPlanService.updateOpAndRelatedEntity(
        OP._id as string,
        {
          ...OP,
          sections: updatedOP,
        },
        OP.changedByUser,
      );
    }
  }

  async getOPTitlesByIds(ids: string[]) {
    return this.operationPlanService.getOPTitlesArr(ids);
  }

  async updateOPWorkEntities(
    operationPlansIds: string[],
    updatedWorkEntity: TWorkEntityNode,
  ) {
    const OPArr = (await this.operationPlanService.findAllByIds(
      operationPlansIds,
    )) as unknown as OperationPlan[];

    for (const OP of OPArr) {
      const updatedOP = this.updateWorkEntityNamesWithCycleCheck(
        OP,
        updatedWorkEntity,
      );

      await this.operationPlanService.updateOpAndRelatedEntity(
        OP._id as string,
        {
          ...OP,
          sections: updatedOP,
        },
        OP.changedByUser,
      );
    }
  }

  // @TODO: Test this
  private updateWorkEntityNamesWithCycleCheck(
    document: OperationPlan,
    workEntity: TWorkEntityNode,
  ): Map<string, Section> {
    function recurse(entity: IActivityEntity) {
      if (entity.item && entity.item.id === workEntity.id) {
        entity.item.name = workEntity.name;
      }

      if (entity.children.length) {
        const modifiedChildren = [];
        for (const child of entity.children) {
          const modifiedChild = recurse(child);
          modifiedChildren.push(modifiedChild);
        }
        entity.children = modifiedChildren;
      }

      return entity;
    }

    const sectionsKeys = Object.keys(document.sections);
    for (const sectionKey of sectionsKeys) {
      if (document.sections[sectionKey].entities) {
        document.sections[sectionKey].entities = document.sections[
          sectionKey
        ].entities
          .map((entity) => recurse(entity))
          .flat();
      }
    }

    return document.sections;
  }
}
