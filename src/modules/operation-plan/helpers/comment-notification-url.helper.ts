export function buildOperationalPlanReviewUrl(
  clientUrl: string,
  planId: string,
): string {
  const base = clientUrl.replace(/\/$/, '');
  return `${base}/operational-plans/${planId}/review`;
}

/**
 * Client opens comments sidebar / highlights a comment (and optional reply) per FE contract.
 */
export function buildCommentDiscussionUrl(
  clientUrl: string,
  planId: string,
  commentId: string,
  replyId?: string | null,
): string {
  const review = buildOperationalPlanReviewUrl(clientUrl, planId);
  const q = new URLSearchParams();
  q.set('commentId', commentId);
  if (replyId) {
    q.set('replyId', replyId);
  }
  return `${review}?${q.toString()}`;
}
