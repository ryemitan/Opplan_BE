import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';

export type TOperationPlanCopy = Omit<
  OperationPlanCopy,
  '_id' | 'mainOpPlanId'
> & {
  id: string;
};
