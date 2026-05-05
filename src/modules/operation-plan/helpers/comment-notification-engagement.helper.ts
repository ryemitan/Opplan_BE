import { ECommentNotificationEventKind } from '@modules/operation-plan/const/comment-notification.constants';

/** Minimal shape for engagement checks (avoids tight coupling to Mongoose documents). */
export type TCommentEngagementThread = {
  textEditedAt?: Date | null;
  updatedAt?: Date | null;
  publishedAt?: Date | null;
  createdAt?: Date | null;
  replies?: Array<{
    _id?: { toString(): string } | string;
    authorId: number;
    createdAt: Date;
  }>;
};

function findReply(
  comment: TCommentEngagementThread,
  replyId: string,
): { authorId: number; createdAt: Date } | null {
  const r = comment.replies?.find(
    (x) => x._id != null && String(x._id) === replyId,
  );
  if (!r) {
    return null;
  }
  return { authorId: r.authorId, createdAt: r.createdAt };
}

function pickRootMentionInstant(
  comment: TCommentEngagementThread,
): Date | null {
  const d =
    comment.textEditedAt ??
    comment.updatedAt ??
    comment.publishedAt ??
    comment.createdAt;
  if (d instanceof Date && !Number.isNaN(d.getTime())) {
    return d;
  }
  return null;
}

/**
 * Instant `T` after which a reply by the recipient counts as “already engaged”.
 */
export function resolveActivityInstant(
  comment: TCommentEngagementThread,
  ev: { kind: string; replyId: string | null },
): Date | null {
  switch (ev.kind) {
    case ECommentNotificationEventKind.MENTION:
      if (ev.replyId) {
        return findReply(comment, ev.replyId)?.createdAt ?? null;
      }
      return pickRootMentionInstant(comment);
    case ECommentNotificationEventKind.REPLY_TO_YOUR_COMMENT:
    case ECommentNotificationEventKind.THREAD_ACTIVITY:
      if (!ev.replyId) {
        return null;
      }
      return findReply(comment, ev.replyId)?.createdAt ?? null;
    default:
      return null;
  }
}

export function hasRecipientRepliedAfter(
  comment: TCommentEngagementThread,
  recipientUserId: number,
  after: Date,
): boolean {
  const afterMs = after.getTime();
  return (
    comment.replies?.some(
      (r) => r.authorId === recipientUserId && r.createdAt.getTime() > afterMs,
    ) ?? false
  );
}

/** Timestamp shown for root-comment mention rows (aligned with suppression anchor). */
export function resolveRootMentionDisplayInstant(
  comment: TCommentEngagementThread,
): Date {
  return (
    pickRootMentionInstant(comment) ??
    comment.updatedAt ??
    comment.createdAt ??
    new Date()
  );
}
