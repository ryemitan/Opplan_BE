import { EActivityType } from '@common/enums/activity-type.enum';
import { IFullDbActivity } from '@modules/activity/interfaces/full-db-activity.interface';
import { plainToInstance } from 'class-transformer';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { EWorkEntityType } from '@common/enums/work-entity.enum';

export class WorkEntityEntity {
  id: number;
  name: string;
  typeId: EWorkEntityType;
  type: EWorkEntityType;
  children: WorkEntityEntity[];
  responsibleDivision?: Pick<Division, 'id' | 'shortName' | 'hasAnOpPlan'>;
  responsibleDepartment?: Pick<Department, 'id' | 'shortName' | 'hasAnOpPlan'>;

  // old stuff
  // hasAnOpPlan: boolean
  // opTitles?: string[];

  // static fromFullDbActivity(fullDbActivity: IFullDbActivity): ActivityEntity {
  //   const { activitiesToOperationPlans } = fullDbActivity;
  //   const hasAnOpPlan = !!(
  //     activitiesToOperationPlans && activitiesToOperationPlans.length
  //   );

  //   return plainToInstance(ActivityEntity, {
  //     id: fullDbActivity.id,
  //     name: fullDbActivity.name,
  //     type: fullDbActivity.type,
  //     hasAnOpPlan,
  //     responsibleDivision: fullDbActivity.responsibleDivision,
  //     responsibleDepartment: fullDbActivity.responsibleDepartment,
  //   } satisfies ActivityEntity);
  // }
}
