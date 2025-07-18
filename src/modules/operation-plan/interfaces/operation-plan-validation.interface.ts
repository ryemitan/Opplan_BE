import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';
import { UUID } from 'crypto';

export interface IKeyProcessesTableRow {
  rowId: UUID;
  keyProcesses: string;
  deliverables: string;
  outcomes: string;
  primaryCustomers: string;
}

export interface IOperationPlanValidationEntityNode {
  type: Omit<EOperationPlanSubsectionEntityType, 'DEPARTMENT'>;
  budget?: number;
  item?: { id: number; name?: string };
  objective?: { id: number; name?: string };
  tierTrackingLevel?: { id: number; title: string }[];
  children?: IOperationPlanValidationEntityNode[];
}

export interface IOperationPlanValidationEntityTraverseResult {
  hasActivityStep: boolean;
  activityIds: Set<number>;
  objectiveIds: Set<number>;
  invalidBudgetNodes: IOperationPlanValidationEntityNode[];
  missingFields: string[];
}
