import { Section } from '@common/database/schemas/section.schema';

/**
 * Resolves OP-plan sections by **what they contain**, never by a hardcoded map
 * key (`section4`, ...) or position. This is the foundation for dynamic,
 * template-driven plans where section keys are opaque and positions vary.
 *
 * A mandatory part appears in **at most one** section (product-confirmed), so
 * the single-match getters below return one `ResolvedSection` or `null`.
 *
 * Works on both shapes a plan's `sections` can take in this codebase:
 *  - a Mongoose `Map<string, Section>` (hydrated documents), and
 *  - a plain `Record<string, Section>` (lean reads / freshly-built objects).
 */

export interface ResolvedSection {
  /** The section's map key (e.g. `section4` for legacy plans, opaque for templates). */
  key: string;
  section: Section;
}

// Input is intentionally permissive: a plan's `sections` is variously a
// Mongoose `Map`, a lean plain object, or an `any`-valued map in this codebase.
// Values are narrowed to `Section` on output.
export type SectionsLike =
  | Map<string, unknown>
  | Record<string, unknown>
  | null
  | undefined;

const toEntries = (sections: SectionsLike): Array<[string, unknown]> => {
  if (!sections) {
    return [];
  }
  if (sections instanceof Map) {
    return Array.from(sections.entries());
  }
  if (typeof sections === 'object') {
    return Object.entries(sections);
  }
  return [];
};

/** Every section matching `predicate`, with its map key. */
export const findSectionsWith = (
  sections: SectionsLike,
  predicate: (section: Section) => boolean,
): ResolvedSection[] =>
  toEntries(sections)
    .filter(([, section]) => section != null && predicate(section as Section))
    .map(([key, section]) => ({ key, section: section as Section }));

/**
 * The single section matching `predicate`, or `null`. Takes the first match
 * (a mandatory part is present at most once, so there is never a second).
 */
export const findSingleSectionWith = (
  sections: SectionsLike,
  predicate: (section: Section) => boolean,
): ResolvedSection | null => findSectionsWith(sections, predicate)[0] ?? null;

// --- Mandatory-part predicates (presence-based) -----------------------------

export const hasEntities = (s: Section): boolean => Array.isArray(s.entities);
export const hasObjectivesActivitiesHierarchy = (s: Section): boolean =>
  s.objectviesActivitiesHierarchy != null;
export const hasManpower = (s: Section): boolean => Array.isArray(s.manpower);
export const hasBudget = (s: Section): boolean => s.budgetData != null;
export const hasKeyProcesses = (s: Section): boolean =>
  s.keyProcessesTable != null;
export const hasWorkPrograms = (s: Section): boolean =>
  Array.isArray(s.workPrograms);

// --- Single-match getters (the common case) ---------------------------------

export const getEntitiesSection = (s: SectionsLike): ResolvedSection | null =>
  findSingleSectionWith(s, hasEntities);
export const getObjectivesHierarchySection = (
  s: SectionsLike,
): ResolvedSection | null =>
  findSingleSectionWith(s, hasObjectivesActivitiesHierarchy);
export const getManpowerSection = (s: SectionsLike): ResolvedSection | null =>
  findSingleSectionWith(s, hasManpower);
export const getBudgetSection = (s: SectionsLike): ResolvedSection | null =>
  findSingleSectionWith(s, hasBudget);
export const getKeyProcessesSection = (
  s: SectionsLike,
): ResolvedSection | null => findSingleSectionWith(s, hasKeyProcesses);
export const getWorkProgramsSection = (
  s: SectionsLike,
): ResolvedSection | null => findSingleSectionWith(s, hasWorkPrograms);
