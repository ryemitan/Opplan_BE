import { EActivityType } from '@common/enums/activity-type.enum';
import { IFullDbActivity } from '@modules/activity/interfaces/full-db-activity.interface';
import { plainToInstance } from 'class-transformer';
import { EActivityResponsibleType } from '@modules/activity/enums/activity-responsible-type.enum';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';

export class ActivityEntity {
  id: number;
  name: string;
  type: EActivityType;
  hasAnOpPlan: boolean;
  responsibleList: ActivityResponsibleEntity[];
  parent: ActivityEntity | null;

  static fromFullDbActivity(fullDbActivity: IFullDbActivity): ActivityEntity {
    const responsibleList: ActivityResponsibleEntity[] = [];
    const {
      parent,
      responsibleDivisions,
      responsibleDepartments,
      activitiesToOperationPlans,
    } = fullDbActivity;
    let hasAnOpPlan = false;

    if (responsibleDepartments && responsibleDepartments.length) {
      for (const responsibleDepartment of responsibleDepartments) {
        if (activitiesToOperationPlans && activitiesToOperationPlans.length) {
          hasAnOpPlan = true;
        }

        responsibleList.push(
          plainToInstance(ActivityResponsibleEntity, {
            id: responsibleDepartment.id,
            type: EActivityResponsibleType.DEPARTMENT,
            name: responsibleDepartment.shortName,
          } satisfies ActivityResponsibleEntity),
        );
      }
    }

    if (responsibleDivisions && responsibleDivisions.length) {
      for (const responsibleDivision of responsibleDivisions) {
        if (activitiesToOperationPlans && activitiesToOperationPlans.length) {
          hasAnOpPlan = true;
        }

        responsibleList.push(
          plainToInstance(ActivityResponsibleEntity, {
            id: responsibleDivision.id,
            type: EActivityResponsibleType.DIVISION,
            name: responsibleDivision.shortName,
          } satisfies ActivityResponsibleEntity),
        );
      }
    }

    return plainToInstance(ActivityEntity, {
      id: fullDbActivity.id,
      name: fullDbActivity.name,
      type: fullDbActivity.type,
      parent: parent
        ? plainToInstance(ActivityEntity, {
            id: parent.id,
            name: parent.name,
            type: parent.type,
            responsibleList: [],
          } satisfies Omit<ActivityEntity, 'hasAnOpPlan' | 'parent'>)
        : null,
      responsibleList,
      hasAnOpPlan,
    } satisfies ActivityEntity);
  }
}

export class ActivityResponsibleEntity {
  id: number;
  type: EActivityResponsibleType;
  name: string;
  activitiesToOperationPlans?: ActivitiesToOperationPlans[];
}
