import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';
import { TDepartmentResponse } from '@common/types/department.types';
import { TDivisionResponse } from '@common/types/division.types';

export type TOperationPlanCopy = Omit<OperationPlanCopy, '_id'> & {
  id: string;
};

export type TOperationPlanCopyWithEntity = TOperationPlanCopy & {
  [key: string]: TDepartmentResponse | TDivisionResponse;
};
