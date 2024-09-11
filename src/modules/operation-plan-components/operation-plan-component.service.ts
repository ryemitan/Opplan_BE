import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';
import { EActivityType } from '@common/enums/activity-type.enum';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { Activity } from '@common/database/models/activity.model';
import { Section } from '@common/database/schemas/section.schema';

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
    const seenObjects = new WeakSet();

    function recurse(obj) {
      if (obj !== null && typeof obj === 'object') {
        if (seenObjects.has(obj)) {
          return obj;
        }
        seenObjects.add(obj);
      }

      if (Array.isArray(obj)) {
        return obj.map((item) => recurse(item));
      } else if (typeof obj === 'object' && obj !== null) {
        if (
          obj.type === EActivityType.ACTIVITY &&
          obj.item &&
          obj.item.id === activityToUpdate.id &&
          obj.item.name !== activityToUpdate.name
        ) {
          obj.item.name = activityToUpdate.name;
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
}
