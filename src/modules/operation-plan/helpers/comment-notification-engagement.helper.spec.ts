import {
  hasRecipientRepliedAfter,
  resolveActivityInstant,
  resolveRootMentionDisplayInstant,
} from './comment-notification-engagement.helper';
import { ECommentNotificationEventKind } from '../const/comment-notification.constants';

describe('comment-notification-engagement.helper', () => {
  const T0 = new Date('2025-01-01T10:00:00.000Z');
  const T1 = new Date('2025-01-01T11:00:00.000Z');
  const T2 = new Date('2025-01-01T12:00:00.000Z');

  describe('resolveActivityInstant', () => {
    it('MENTION root uses textEditedAt chain', () => {
      const comment = {
        textEditedAt: T1,
        updatedAt: T0,
        publishedAt: T0,
        createdAt: T0,
        replies: [],
      };
      expect(
        resolveActivityInstant(comment, {
          kind: ECommentNotificationEventKind.MENTION,
          replyId: null,
        }),
      ).toEqual(T1);
    });

    it('MENTION in reply uses that reply createdAt', () => {
      const comment = {
        replies: [
          {
            _id: '507f1f77bcf86cd799439011',
            authorId: 1,
            createdAt: T1,
          },
        ],
      };
      expect(
        resolveActivityInstant(comment, {
          kind: ECommentNotificationEventKind.MENTION,
          replyId: '507f1f77bcf86cd799439011',
        }),
      ).toEqual(T1);
    });

    it('REPLY_TO_YOUR uses triggering reply createdAt', () => {
      const comment = {
        replies: [
          {
            _id: '507f1f77bcf86cd799439011',
            authorId: 2,
            createdAt: T1,
          },
        ],
      };
      expect(
        resolveActivityInstant(comment, {
          kind: ECommentNotificationEventKind.REPLY_TO_YOUR_COMMENT,
          replyId: '507f1f77bcf86cd799439011',
        }),
      ).toEqual(T1);
    });

    it('THREAD_ACTIVITY uses triggering reply createdAt', () => {
      const comment = {
        replies: [
          {
            _id: 'aaa',
            authorId: 2,
            createdAt: T1,
          },
        ],
      };
      expect(
        resolveActivityInstant(comment, {
          kind: ECommentNotificationEventKind.THREAD_ACTIVITY,
          replyId: 'aaa',
        }),
      ).toEqual(T1);
    });
  });

  describe('hasRecipientRepliedAfter', () => {
    it('returns true when recipient has a reply strictly after T', () => {
      const comment = {
        replies: [
          { _id: 'r1', authorId: 99, createdAt: T1 },
          { _id: 'r2', authorId: 5, createdAt: T2 },
        ],
      };
      expect(hasRecipientRepliedAfter(comment, 5, T1)).toBe(true);
    });

    it('returns false when recipient only replied at or before T', () => {
      const comment = {
        replies: [
          { _id: 'r1', authorId: 5, createdAt: T1 },
          { _id: 'r2', authorId: 5, createdAt: T1 },
        ],
      };
      expect(hasRecipientRepliedAfter(comment, 5, T1)).toBe(false);
    });

    it('returns false when another user replied after T', () => {
      const comment = {
        replies: [{ _id: 'r1', authorId: 99, createdAt: T2 }],
      };
      expect(hasRecipientRepliedAfter(comment, 5, T1)).toBe(false);
    });
  });

  describe('resolveRootMentionDisplayInstant', () => {
    it('falls back like pickRootMentionInstant', () => {
      expect(
        resolveRootMentionDisplayInstant({
          publishedAt: T1,
          createdAt: T0,
        }),
      ).toEqual(T1);
    });
  });
});
