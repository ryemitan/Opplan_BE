import { Model } from 'mongoose';

/**
 * Depth- and section-key-independent scan of an OP plan's `sections` tree,
 * collecting every op-type tier id referenced by a `tierTrackingLevel` tag.
 *
 * A `tierTrackingLevel` (an array of `{ id, title, uid }`) can sit under **any**
 * section key (`section4`, or a template-driven section GUID) and at **any**
 * nesting depth within the entities/children tree — a fixed dot-path such as
 * `sections.section4.entities.tierTrackingLevel.id` would miss most of them
 * (the same class of bug as the dashboard depth ladder, AOP-6797). So we walk
 * the tree generically and collect by key name.
 *
 * Used by the Tier usage guard/flags (AOP-1234): a tier is "used" by an OP plan
 * when one of its op-type `assessment_level` child ids appears here.
 */
export function collectTierTrackingIds(
  node: unknown,
  out: Set<number>,
  depth = 0,
): void {
  // 50 is well past any real OP nesting; a guard against pathological/cyclic data.
  if (node == null || typeof node !== 'object' || depth > 50) {
    return;
  }

  if (Array.isArray(node)) {
    for (const element of node) {
      collectTierTrackingIds(element, out, depth + 1);
    }
    return;
  }

  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === 'tierTrackingLevel' && Array.isArray(value)) {
      for (const tag of value) {
        const id = (tag as { id?: unknown })?.id;
        if (typeof id === 'number') {
          out.add(id);
        }
      }
      // The tags themselves are leaves ({ id, title, uid }) — no deeper ids.
      continue;
    }
    collectTierTrackingIds(value, out, depth + 1);
  }
}

/**
 * Scan an OP-plan collection (main plans or per-user copies) for the op-type
 * tier ids in use, walking each document's `sections` tree via
 * `collectTierTrackingIds`. Plain `find` + in-memory walk (no aggregation
 * pipeline) to stay DocumentDB-safe; a lean projection keeps only `sections`.
 * `activeYearOnly` restricts to current/future planning years (year >= current)
 * for the Retire check. Shared by the main + copy repositories so the two scans
 * can't drift.
 */
export async function scanTierIdsInUse(
  model: Model<any>,
  activeYearOnly: boolean,
): Promise<Set<number>> {
  const filter: Record<string, unknown> = {};
  if (activeYearOnly) {
    filter.year = { $gte: new Date().getFullYear() };
  }
  const ids = new Set<number>();
  const cursor = model.find(filter, { sections: 1, _id: 0 }).lean().cursor();
  for await (const doc of cursor) {
    collectTierTrackingIds((doc as { sections?: unknown }).sections, ids);
  }
  return ids;
}
