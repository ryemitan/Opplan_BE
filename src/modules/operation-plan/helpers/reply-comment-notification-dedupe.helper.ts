/**
 * Pure helpers for "mention-only" rule on new reply: users listed in
 * `mentionedUserIds` of that reply only receive MENTION, not REPLY_TO_YOUR or THREAD for the same reply.
 */
export function shouldEnqueueReplyToYoursForReply(params: {
  parentAuthorId: number;
  actorUserId: number;
  mentionedUserIds: number[];
}): boolean {
  if (params.parentAuthorId === params.actorUserId) {
    return false;
  }
  return !params.mentionedUserIds.includes(params.parentAuthorId);
}

export function threadActivityRecipientIdsForReply(params: {
  participantIds: Iterable<number>;
  actorUserId: number;
  parentAuthorId: number;
  mentionedUserIds: number[];
}): number[] {
  const mentioned = new Set(params.mentionedUserIds);
  const out: number[] = [];
  for (const uid of params.participantIds) {
    if (uid === params.actorUserId || uid === params.parentAuthorId) {
      continue;
    }
    if (mentioned.has(uid)) {
      continue;
    }
    out.push(uid);
  }
  return out;
}
