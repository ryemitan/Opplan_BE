export interface ActivityDuplicate {
  operationPlanId: string;
  operationPlanTitle: string;
  activityName: string;
  keyActivityName?: string;
}

export interface ActivityDuplicateResponse {
  duplicates: ActivityDuplicate[];
  totalDuplicates: number;
}

export interface DuplicateResolutionRequest {
  activityName: string;
  duplicateOpId: string;
}
