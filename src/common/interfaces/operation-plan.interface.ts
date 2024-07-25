import { IDivisionBaseResponse } from '@common/interfaces/division.interface';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { IDepartmentBaseResponse } from '@common/interfaces/department.interface';

export interface IOperationPlanBaseResponse {
  id: string;
  entityType: EOperationPlanEntityType;
  entityId: number;
  year: number;
  subsection: string;
  description: string;
  image: string;
  opPlanHTML: string;
  division?: IDivisionBaseResponse;
  department?: IDepartmentBaseResponse;
  createdAt: Date;
  updatedAt: Date;
}
