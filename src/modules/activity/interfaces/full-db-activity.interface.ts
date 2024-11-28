import { EActivityType } from '@common/enums/activity-type.enum';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

export interface IFullDbActivity {
  id: number;
  name: string;
  type: EActivityType;
  createdAt: Date;
  updatedAt: Date;
  responsibleDepartment?: Pick<Department, 'id' | 'shortName' | 'hasAnOpPlan'>;
  responsibleDivision?: Pick<Division, 'id' | 'shortName' | 'hasAnOpPlan'>;
  activitiesToOperationPlans?: ActivitiesToOperationPlans[];
}
