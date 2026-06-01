import {
  buildCommentDiscussionUrl,
  buildOperationalPlanReviewUrl,
} from './comment-notification-url.helper';

describe('comment-notification-url.helper', () => {
  const ctx = { entityType: 'Department', isCopy: false };

  describe('buildOperationalPlanReviewUrl', () => {
    it('builds a url with a configured clientUrl (trailing slash stripped)', () => {
      const url = buildOperationalPlanReviewUrl(
        'https://app.example.com/',
        'plan-1',
        ctx,
      );
      expect(url).toContain(
        'https://app.example.com/operational-plans/plan-1/review',
      );
      expect(url).toContain('entityType=Department');
    });

    it('does not throw when clientUrl is undefined', () => {
      expect(() =>
        buildOperationalPlanReviewUrl(
          undefined as unknown as string,
          'plan-1',
          ctx,
        ),
      ).not.toThrow();
      const url = buildOperationalPlanReviewUrl(
        undefined as unknown as string,
        'plan-1',
        ctx,
      );
      expect(url.startsWith('/operational-plans/plan-1/review')).toBe(true);
    });
  });

  describe('buildCommentDiscussionUrl', () => {
    it('does not throw when clientUrl is undefined', () => {
      expect(() =>
        buildCommentDiscussionUrl(
          undefined as unknown as string,
          'plan-1',
          'comment-1',
          null,
          ctx,
        ),
      ).not.toThrow();
      const url = buildCommentDiscussionUrl(
        undefined as unknown as string,
        'plan-1',
        'comment-1',
        null,
        ctx,
      );
      expect(url).toContain('commentId=comment-1');
    });
  });
});
