/** Sliding debounce window per recipient and plan (ms). */
export const COMMENT_NOTIFICATION_DEBOUNCE_MS = 5 * 60 * 1000;

/** Display timezone for email timestamps (bank regional default). */
export const COMMENT_NOTIFY_DISPLAY_TIMEZONE = 'Africa/Cairo';

export const ECommentNotificationEventKind = {
  MENTION: 'mention',
  REPLY_TO_YOUR_COMMENT: 'reply_to_your_comment',
  THREAD_ACTIVITY: 'thread_activity',
  COMMENT_RESOLVED: 'comment_resolved',
  COMMENT_REOPENED: 'comment_reopened',
} as const;

export type TCommentNotificationEventKind =
  (typeof ECommentNotificationEventKind)[keyof typeof ECommentNotificationEventKind];
