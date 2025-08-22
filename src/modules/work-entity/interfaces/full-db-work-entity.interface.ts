import { EActivityType } from '@common/enums/activity-type.enum';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

export interface IFullDbWorkEntity {
  id: number;
  // @TODO: Add to a type
  typeId: 1 | 2 | 3 | 4;
  name: string;
  parentId: number | null;
  depth: number;
  path: string;

  // id: number;
  // name: string;
  // type: EActivityType;
  // createdAt: Date;
  // updatedAt: Date;
  // responsibleDepartment?: Pick<Department, 'id' | 'shortName' | 'hasAnOpPlan'>;
  // responsibleDivision?: Pick<Division, 'id' | 'shortName' | 'hasAnOpPlan'>;
  // activitiesToOperationPlans?: ActivitiesToOperationPlans[];
}
