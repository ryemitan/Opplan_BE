import { compareObjects } from '@common/helpers/object.helper';
import { Section } from '@common/database/schemas/section.schema';
import { DiffResult } from '@common/interfaces/operation-plan.interface';

/**
 * A per-section container as it reaches conflict detection. Depending on the
 * read path Mongoose hands sections back as a native `Map` (hydrated) or a
 * plain object (`.lean()` / after a JSON round-trip through image processing),
 * so the util normalizes both.
 */
type SectionContainer =
  | Map<string, Section>
  | Record<string, Section>
  | undefined
  | null;

export interface ISectionMergeResult {
  /**
   * Genuine conflicts only — sections that diverged in BOTH the published
   * version and this copy relative to the common base. Paths are prefixed
   * `sections.<key>...` to match the whole-document shape the FE already
   * renders (AOP-3677).
   */
  conflicts: DiffResult[];
  /**
   * The 3-way merge result: keep the copy's section, except where only the
   * published version changed it (fast-forward), so a publish never silently
   * reverts another user's untouched-by-me sections. Conflicting sections keep
   * the copy's value until the user resolves them.
   */
  merged: Record<string, Section>;
}

const toRecord = (container: SectionContainer): Record<string, Section> => {
  if (!container) return {};
  if (container instanceof Map) return Object.fromEntries(container);
  return container;
};

/**
 * Whether a section container actually holds sections. An empty `{}` base is
 * truthy but useless as a 3-way ancestor (every real section reads as "changed
 * vs base", collapsing detection back to a 2-way diff), so callers use this to
 * decide whether a base snapshot is trustworthy before running the 3-way path.
 */
export const hasSections = (container: SectionContainer): boolean =>
  Object.keys(toRecord(container)).length > 0;

/**
 * `compareObjects` already ignores volatile keys (`_id`/`uid`/`rowId`/
 * timestamps), so a section that differs only by regenerated ids is "unchanged".
 */
const sectionChanged = (a?: Section, b?: Section): boolean =>
  compareObjects(a ?? {}, b ?? {}).length > 0;

/**
 * 3-way, section-keyed conflict detection for the collaborative OP-edit flow
 * (AOP-3677). Given the fork-time `base`, the freshly published `theirs`
 * (main), and `mine` (this user's copy), a section is a conflict only when it
 * changed on BOTH sides relative to `base` and the two results differ. Sections
 * changed only in `theirs` fast-forward into `merged`; everything else keeps the
 * copy's value.
 *
 * Sections align by map key (both `main` and the copy key sections the same
 * way), so there is no positional risk at the section level. The residual
 * positional-array limitation inside `compareObjects` can only over-report a
 * section that BOTH sides edited — already a genuine conflict — so it cannot
 * resurrect the cross-section false positive this fix removes.
 */
export const detectSectionConflicts = (
  base: SectionContainer,
  theirs: SectionContainer,
  mine: SectionContainer,
): ISectionMergeResult => {
  const baseR = toRecord(base);
  const theirsR = toRecord(theirs);
  const mineR = toRecord(mine);

  const keys = new Set([
    ...Object.keys(baseR),
    ...Object.keys(theirsR),
    ...Object.keys(mineR),
  ]);

  const conflicts: DiffResult[] = [];
  const merged: Record<string, Section> = {};

  for (const key of keys) {
    const baseS = baseR[key];
    const theirsS = theirsR[key];
    const mineS = mineR[key];

    const mineChanged = sectionChanged(baseS, mineS);
    const theirsChanged = sectionChanged(baseS, theirsS);

    if (mineChanged && theirsChanged && sectionChanged(theirsS, mineS)) {
      // Both users edited this section to different values → real conflict.
      const sectionDiffs = compareObjects(theirsS ?? {}, mineS ?? {}).map(
        (diff) => ({
          ...diff,
          path: `sections.${key}${diff.path ? `.${diff.path}` : ''}`,
        }),
      );
      conflicts.push(...sectionDiffs);
      // Keep the copy's value until the user resolves it.
      if (mineS !== undefined) merged[key] = mineS;
    } else if (theirsChanged && !mineChanged) {
      // Only the published version changed this section → fast-forward.
      if (theirsS !== undefined) merged[key] = theirsS;
    } else {
      // Only the copy changed it, or neither did → keep the copy's value.
      const winner = mineS ?? theirsS ?? baseS;
      if (winner !== undefined) merged[key] = winner;
    }
  }

  return { conflicts, merged };
};
