/**
 * Review page expects `entityType` + `isCopy`; discussion links merge those with comment/reply IDs.
 */
export type TOperationalPlanReviewQueryContext = {
  entityType: string;
  isCopy?: boolean;
};

function setIsCopyParam(
  q: URLSearchParams,
  ctx: TOperationalPlanReviewQueryContext,
): void {
  q.set('isCopy', JSON.stringify(ctx.isCopy ?? false));
}

export function buildOperationalPlanReviewUrl(
  clientUrl: string,
  planId: string,
  ctx: TOperationalPlanReviewQueryContext,
): string {
  const base = (clientUrl ?? '').replace(/\/$/, '');
  const q = new URLSearchParams();
  q.set('entityType', ctx.entityType);
  setIsCopyParam(q, ctx);
  return `${base}/operational-plans/${planId}/review?${q.toString()}`;
}

/**
 * Opens review with discussion deep-link. Query order: commentId → replyId? → entityType → isCopy.
 */
export function buildCommentDiscussionUrl(
  clientUrl: string,
  planId: string,
  commentId: string,
  replyId: string | null | undefined,
  ctx: TOperationalPlanReviewQueryContext,
): string {
  const base = (clientUrl ?? '').replace(/\/$/, '');
  const q = new URLSearchParams();
  q.set('commentId', commentId);
  if (replyId) {
    q.set('replyId', replyId);
  }
  q.set('entityType', ctx.entityType);
  setIsCopyParam(q, ctx);
  return `${base}/operational-plans/${planId}/review?${q.toString()}`;
}
