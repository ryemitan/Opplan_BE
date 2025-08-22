import { EActivityType } from '@common/enums/activity-type.enum';
import { IFullDbActivity } from '@modules/activity/interfaces/full-db-activity.interface';
import { plainToInstance } from 'class-transformer';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

export class WorkEntityEntity {
  id: number;
  name: string;
  typeId: 1 | 2 | 3 | 4;
  children: WorkEntityEntity[];

  // old stuff
  // id: number;
  // name: string;
  // type: EActivityType;
  // hasAnOpPlan: boolean;
  // opTitles?: string[];
  // responsibleDivision?: Pick<Division, 'id' | 'shortName' | 'hasAnOpPlan'>;
  // responsibleDepartment?: Pick<Department, 'id' | 'shortName' | 'hasAnOpPlan'>;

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
