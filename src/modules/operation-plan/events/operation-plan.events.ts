import { OperationPlanSseEventData } from '@modules/operation-plan/events/operation-plan-sse.types';

export const getOPOnEditEventKey = (opId: string) => `OP_ON_EDIT_${opId}`;
export const getOPCommentsEventKey = (opId: string) => `OP_COMMENTS_${opId}`;

export interface SseEvent {
  type: string;
  data?: OperationPlanSseEventData;
}
