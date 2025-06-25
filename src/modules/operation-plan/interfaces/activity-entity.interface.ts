import { EActivityType } from '@common/enums/activity-type.enum';
import { EStepStatus } from '@modules/progress-reporting/enums/step-status.enum';

export interface IActivityEntity {
  type: EActivityType | 'STEP' | 'UNIT';
  item: { id: number; name: string };
  children: IActivityEntity[];
  manpower?: { id: number }[];
  info?: {
    status: EStepStatus;
    timeSpent?: number;
    budgetSpent?: number;
    description?: string;
  };
  objective?: { id: number; name: string };
  description?: string;
}

export interface IObjectiveActivityEntity {
  entityId: number;
  entityName: string;
  objectiveId: number;
  objectiveName: string;
  type: IActivityEntity;
}

// @TODO: Move elsewhere and rename
export interface IObjectiveActivityNode {
  id: number;
  name: string;
  tierId: number;
  children?: IObjectiveActivityNode[];
  activities?: any[];
}
