import {
  buildCommentDiscussionUrl,
  buildOperationalPlanReviewUrl,
} from './comment-notification-url.helper';

describe('comment-notification-url.helper', () => {
  it('buildOperationalPlanReviewUrl normalizes trailing slash', () => {
    expect(buildOperationalPlanReviewUrl('https://app.example/', 'abc')).toBe(
      'https://app.example/operational-plans/abc/review',
    );
  });

  it('buildCommentDiscussionUrl includes commentId and optional replyId', () => {
    const u = buildCommentDiscussionUrl(
      'https://app.example',
      'p1',
      'c1',
      'r1',
    );
    expect(u).toContain('commentId=c1');
    expect(u).toContain('replyId=r1');
    expect(u).toContain('/operational-plans/p1/review');
  });
});
