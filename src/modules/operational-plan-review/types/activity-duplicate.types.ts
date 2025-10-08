import { string } from 'joi';

export interface ActivityStep {
  id: string;
  type: 'STEP';
  name: string;
}

export interface DuplicateActivityInfo {
  id: number;
  description: string;
  keyActivityName: string;
  keyActivityId: number;
}
export interface DuplicateActivityPlanInfo {
  id: string;
  name: string;
  entityType: string;
  status: string;
  entityShortName?: string;
}

export interface CompleteDuplicateActivityInfo {
  id: number;
  description: string;
  keyActivityName: string;
  keyActivityId: number;
  opPlan: DuplicateActivityPlanInfo;
}

export interface DuplicateCheckResponse {
  rows: CompleteDuplicateActivityInfo[];
  count: number;
}
