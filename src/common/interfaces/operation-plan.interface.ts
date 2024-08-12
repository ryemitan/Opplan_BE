import { IDivisionWithoutJoins } from '@common/interfaces/division.interface';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';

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
  status: EOperationPlanStatus;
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
