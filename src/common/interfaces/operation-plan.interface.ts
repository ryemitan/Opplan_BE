import { IDivisionWithoutJoins } from '@common/interfaces/division.interface';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';

export interface IOPPlanUser {
  id: number;
  firstName: string;
  lastName: string;
}

export interface IOperationPlanBaseResponse {
  id: string;
  entityType: EOperationPlanEntityType;
  entityId: number;
  year: number;
  subsection: string;
  description: string;
  image: string;
  opPlanHTML: string;
  division?: IDivisionWithoutJoins;
  department?: IDepartmentBaseResponseWithoutJoins;
  createdAt: Date;
  updatedAt: Date;
  changedByUser: IOPPlanUser;
  approvedByUser: IOPPlanUser;
}
