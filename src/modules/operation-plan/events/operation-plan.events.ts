import { TUserBase } from '@common/types/user.types';

export const getOPOnEditEventKey = (opId: string) => `OP_ON_EDIT_${opId}`;

export interface SseEvent {
  type: string;
  data?: TUserBase[];
}
