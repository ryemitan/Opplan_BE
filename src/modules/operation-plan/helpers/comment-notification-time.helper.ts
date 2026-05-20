import { COMMENT_NOTIFY_DISPLAY_TIMEZONE } from '@modules/operation-plan/const/comment-notification.constants';

export function formatCommentNotificationTimestamp(
  isoOrDate: string | Date,
  timeZone: string = COMMENT_NOTIFY_DISPLAY_TIMEZONE,
): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'shortOffset',
  }).format(d);
}
