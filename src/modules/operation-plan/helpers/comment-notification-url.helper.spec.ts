import {
  buildCommentDiscussionUrl,
  buildOperationalPlanReviewUrl,
} from './comment-notification-url.helper';

const ctx = { entityType: 'Department', isCopy: false };

describe('comment-notification-url.helper', () => {
  it('buildOperationalPlanReviewUrl normalizes trailing slash and adds review params', () => {
    expect(
      buildOperationalPlanReviewUrl('https://app.example/', 'abc', ctx),
    ).toBe(
      'https://app.example/operational-plans/abc/review?entityType=Department&isCopy=false',
    );
  });

  it('buildCommentDiscussionUrl includes commentId, replyId, entityType, isCopy in order', () => {
    const u = buildCommentDiscussionUrl(
      'https://app.example',
      'p1',
      'c1',
      'r1',
      ctx,
    );
    expect(u).toBe(
      'https://app.example/operational-plans/p1/review?commentId=c1&replyId=r1&entityType=Department&isCopy=false',
    );
  });

  it('buildCommentDiscussionUrl omits replyId when absent', () => {
    const u = buildCommentDiscussionUrl(
      'https://app.example',
      'p1',
      'c1',
      null,
      ctx,
    );
    expect(u).toBe(
      'https://app.example/operational-plans/p1/review?commentId=c1&entityType=Department&isCopy=false',
    );
    expect(u).not.toContain('replyId');
  });

  it('buildCommentDiscussionUrl omits replyId when empty string', () => {
    const u = buildCommentDiscussionUrl(
      'https://app.example',
      'p1',
      'c1',
      '',
      ctx,
    );
    expect(u).not.toContain('replyId');
  });
});
