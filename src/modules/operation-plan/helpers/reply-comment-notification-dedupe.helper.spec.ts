import {
  shouldEnqueueReplyToYoursForReply,
  threadActivityRecipientIdsForReply,
} from './reply-comment-notification-dedupe.helper';

describe('reply-comment-notification-dedupe.helper', () => {
  describe('shouldEnqueueReplyToYoursForReply', () => {
    it('returns false when actor is parent author', () => {
      expect(
        shouldEnqueueReplyToYoursForReply({
          parentAuthorId: 1,
          actorUserId: 1,
          mentionedUserIds: [],
        }),
      ).toBe(false);
    });

    it('returns false when parent is mentioned in this reply', () => {
      expect(
        shouldEnqueueReplyToYoursForReply({
          parentAuthorId: 1,
          actorUserId: 2,
          mentionedUserIds: [1, 3],
        }),
      ).toBe(false);
    });

    it('returns true when parent is not actor and not in mentions', () => {
      expect(
        shouldEnqueueReplyToYoursForReply({
          parentAuthorId: 1,
          actorUserId: 2,
          mentionedUserIds: [3],
        }),
      ).toBe(true);
    });
  });

  describe('threadActivityRecipientIdsForReply', () => {
    it('excludes actor, parent, and mentioned users', () => {
      const ids = threadActivityRecipientIdsForReply({
        participantIds: [1, 2, 3, 4],
        actorUserId: 9,
        parentAuthorId: 1,
        mentionedUserIds: [3],
      });
      expect(ids.sort((a, b) => a - b)).toEqual([2, 4]);
    });
  });
});
