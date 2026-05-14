import { User } from '@common/database/models/user.model';
import { TUserBase } from '@common/types/user.types';

/** Redis payload for active editors list on OP edit channel. */
export type OperationPlanSseActiveUpdatersData = TUserBase[];

/** Emitted when main OP document is updated during edit. */
export type OperationPlanSseMainDocumentUpdatedData = Partial<User>;

export type OperationPlanSseCommentsUpdatedAction =
  | 'comment_updated'
  | 'comment_deleted'
  | 'reply_created'
  | 'reply_updated'
  | 'comment_resolved'
  | 'comment_unresolved';

export type OperationPlanSseCommentsUpdatedData = {
  action: OperationPlanSseCommentsUpdatedAction;
  commentId: string;
  replyId?: string;
};

export type OperationPlanSseEventData =
  | OperationPlanSseActiveUpdatersData
  | OperationPlanSseMainDocumentUpdatedData
  | OperationPlanSseCommentsUpdatedData;
