import { EActivityType } from '@common/enums/activity-type.enum';

export interface IFullDbActivity {
  id: number;
  name: string;
  type: EActivityType;
  createdAt: Date;
  updatedAt: Date;
  responsibleDepartments?: IActivityDepartment[];
  responsibleDivisions?: IActivityDivision[];
  parent: IFullDbActivity | null;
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
