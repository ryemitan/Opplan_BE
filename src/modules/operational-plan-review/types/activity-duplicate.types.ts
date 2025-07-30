import { string } from 'joi';

export interface ActivityStep {
  id: string;
  type: 'STEP';
  name: string;
}
//
// export interface DuplicateActivityInfo {
//   activityId: string;
//   activityName: string;
//   keyActivityName: string;
//   operationalPlanId: string;
//   operationalPlanName: string;
//   department?: string;
//   division?: string;
// }
export interface DuplicateActivityInfo {
  id: number;
  name: string;
  entityType: string;
}
export interface DuplicateActivityPlanInfo {
  id: string;
  description: string;
  keyActivityName: string;
  keyActivityId: number;
}

export interface CompleteDuplicateActivityInfo {
  stepInfo: DuplicateActivityInfo;
  opplanInfo: DuplicateActivityPlanInfo;
  duplicationId: string;
}

export interface DuplicateCheckResponse {
  // duplicates: DuplicateActivityInfo[];
  duplicates: CompleteDuplicateActivityInfo[];
  totalDuplicates: number;
}
