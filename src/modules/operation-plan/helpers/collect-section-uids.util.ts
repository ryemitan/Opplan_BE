/**
 * Collects opaque `uid` values (and legacy `rowId`) from plan `sections`
 * for comment anchor validation. Does not interpret structure beyond recursion.
 */
export function collectItemUidsFromSections(sections: unknown): Set<string> {
  const set = new Set<string>();

  const visit = (node: unknown): void => {
    if (node === null || node === undefined) {
      return;
    }
    const t = typeof node;
    if (t === 'string' || t === 'number' || t === 'boolean') {
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item);
      }
      return;
    }
    if (t !== 'object') {
      return;
    }
    const o = node as Record<string, unknown>;
    if (typeof o.uid === 'string' && o.uid.length > 0) {
      set.add(o.uid);
    }
    if (typeof o.rowId === 'string' && o.rowId.length > 0) {
      set.add(o.rowId);
    }
    for (const key of Object.keys(o)) {
      visit(o[key]);
    }
  };

  if (sections && typeof sections === 'object') {
    const root = sections as Record<string, unknown>;
    for (const key of Object.keys(root)) {
      visit(root[key]);
    }
  }

  return set;
}
