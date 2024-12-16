import { EActivityType } from '@common/enums/activity-type.enum';
import { EStepStatus } from '@modules/progress-reporting/enums/step-status.enum';

export interface IActivityEntity {
  type: EActivityType | 'STEP';
  item: { id: number; name: string };
  children: IActivityEntity[];
  manpower?: { id: number }[];
  info?: {
    status: EStepStatus;
    timeSpent?: number;
    budgetSpent?: number;
    description?: string;
  };
}
