/**
 * Optional server-side blocklist for anchors that must not receive comments
 * (system-generated / auto-calculated fields).
 */
export const COMMENT_NON_ANNOTATABLE_ANCHORS: ReadonlyArray<{
  readonly itemUidPrefix?: string;
  readonly subFieldExact?: string;
}> = [];

export type TCommentAnchorInput = { itemUid: string; subField?: string };

export function isCommentAnchorNonAnnotatable(
  anchor: TCommentAnchorInput,
): boolean {
  if (!COMMENT_NON_ANNOTATABLE_ANCHORS.length) {
    return false;
  }
  return COMMENT_NON_ANNOTATABLE_ANCHORS.some((rule) => {
    if (
      rule.subFieldExact !== undefined &&
      anchor.subField !== rule.subFieldExact
    ) {
      return false;
    }
    if (
      rule.itemUidPrefix !== undefined &&
      !anchor.itemUid.startsWith(rule.itemUidPrefix)
    ) {
      return false;
    }
    return rule.subFieldExact !== undefined || rule.itemUidPrefix !== undefined;
  });
}
