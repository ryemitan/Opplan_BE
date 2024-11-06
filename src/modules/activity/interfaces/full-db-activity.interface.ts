import { EActivityType } from '@common/enums/activity-type.enum';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';

export interface IFullDbActivity {
  id: number;
  name: string;
  type: EActivityType;
  createdAt: Date;
  updatedAt: Date;
  responsibleDepartments?: IActivityDepartment[];
  responsibleDivisions?: IActivityDivision[];
  activitiesToOperationPlans?: ActivitiesToOperationPlans[];
}

export interface IActivityDepartment {
  id: number;
  shortName: string;
  hasAnOpPlan: boolean;
}

export interface IActivityDivision {
  id: number;
  shortName: string;
  hasAnOpPlan: boolean;
}
