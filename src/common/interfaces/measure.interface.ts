import { ITargetTypeBase } from '@common/interfaces/target-type.interface';

export interface IMeasureBase {
  id: number;
  targetTypeId: number;
  measureId: string;
  measureName: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
  targetType: ITargetTypeBase;
  hasOpPlan: boolean;
  opTitles?: string[];
}
