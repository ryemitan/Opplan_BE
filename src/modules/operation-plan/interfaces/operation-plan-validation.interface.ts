import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';
import { UUID } from 'crypto';
import { IRichTextValue } from '@common/interfaces/operation-plan.interface';

export interface IKeyProcessesTableRow {
  rowId: UUID;
  keyProcesses: IRichTextValue;
  deliverables: IRichTextValue;
  outcomes: IRichTextValue;
  primaryCustomers: IRichTextValue;
}

export interface IOperationPlanValidationEntityNode {
  type: EOperationPlanSubsectionEntityType;
  budget?: number;
  item?: { id: number; name?: string };
  objective?: { id: number; name?: string };
  tierTrackingLevel?: { id: number; title: string }[];
  children?: IOperationPlanValidationEntityNode[];
  description?: string;
  manpower?: Array<any>;
  outcomes?: string;
  timeline?: number;
  measure?: any;
  tracking?: string;
  // target fields for STEP measure
  targetCurrency?: number;
  targetDate?: string;
  targetNumber?: number;
  targetPercentage?: number;
  targetText?: string;
  plannedTime?: number;
  plannedTimeUnit?: string;
}

export interface IOperationPlanValidationEntityTraverseResult {
  hasActivityStep: boolean;
  activityIds: Set<number>;
  objectiveIds: Set<number>;
  invalidBudgetNodes: IOperationPlanValidationEntityNode[];
  missingFields: string[];
}
