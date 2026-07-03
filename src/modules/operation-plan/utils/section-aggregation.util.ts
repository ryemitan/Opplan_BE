/**
 * P7 — location-independent dashboard/reporting aggregations.
 *
 * The existing pipelines in `operation-plan.repository.ts` read mandatory parts
 * from hardcoded section keys (`$sections.section4.entities`,
 * `$sections.section6.manpower`, ...). For dynamic, template-driven plans those
 * parts can sit under any key, at any position.
 *
 * Rather than rewrite the (deep, repetitive) pipeline bodies, each stage below
 * RESOLVES a part by **presence** — scanning every section in the `sections`
 * map — and writes it back to the **legacy fixed path the body already reads**.
 * So the body is left untouched; only a single normalizing stage is prepended.
 *
 * ── Parity guarantee ─────────────────────────────────────────────────────────
 * A mandatory part appears in **at most one** section per plan (product-confirmed).
 * For legacy plans the part already sits at its fixed key, so the resolved value
 * equals the original and writing it back is a **no-op** — pipeline output is
 * byte-identical. This is what makes the rewrite safe to ship before any dynamic
 * plan exists.
 *
 * ── Scope ────────────────────────────────────────────────────────────────────
 * These stages cover the array-valued parts read by the dashboard/reporting
 * pipelines: `entities` and `objectviesActivitiesHierarchy`. Manpower needs no
 * stage — no aggregation reads `section6.manpower` (the dashboard's manpower is
 * the step-level `entities.children.manpower`, covered by entity normalization).
 * Budget is intentionally NOT handled here — it stays on its legacy path
 * (`dashboard-expenditure-aggregation.util.ts`) until PB defines the tree.
 */

import { PipelineStage } from 'mongoose';

/**
 * A MongoDB aggregation expression that concatenates the array-valued `field`
 * from **every** section into a single array. Null-safe: sections without the
 * field (missing or `null`, e.g. `objectviesActivitiesHierarchy` defaults to
 * `null`) contribute nothing. Because a part lives in at most one section, the
 * result is that one section's array (or `[]`).
 */
const collectArrayFromAllSections = (field: string) => ({
  $reduce: {
    input: { $ifNull: [{ $objectToArray: '$sections' }, []] },
    initialValue: [],
    in: {
      $concatArrays: ['$$value', { $ifNull: [`$$this.v.${field}`, []] }],
    },
  },
});

/**
 * Normalizes the entities hierarchy to `sections.section4.entities` so the
 * legacy entity pipelines work regardless of which section actually holds it.
 * No-op for legacy plans (entities already at `section4`).
 */
export const normalizeEntitiesStage: PipelineStage.AddFields = {
  $addFields: {
    'sections.section4.entities': collectArrayFromAllSections('entities'),
  },
};

/**
 * Normalizes the objectives/activities hierarchy to
 * `sections.section4.objectviesActivitiesHierarchy` (note: the legacy field-name
 * typo is preserved on purpose — renaming it is a separate, risky migration).
 * No-op for legacy plans.
 */
export const normalizeObjectivesHierarchyStage: PipelineStage.AddFields = {
  $addFields: {
    'sections.section4.objectviesActivitiesHierarchy':
      collectArrayFromAllSections('objectviesActivitiesHierarchy'),
  },
};
