import { EWorkEntityTypeId } from '@common/enums/work-entity.enum';

/**
 * Display labels shown in the UI Type column for each work-entity type. OP Plan
 * Elements search (AOP-6903) matches the label the user sees ("Key Activity"),
 * not the raw `work_entity_type.name` code (`KEY-ACTIVITY`) — so type search
 * resolves the label to typeId(s) and matches `work_entity."typeId"`.
 * Mirrors the private `workEntityTypeLabel` map in work-entity.service.ts;
 * keep the two in sync (covered by the util spec's completeness check).
 */
export const WORK_ENTITY_TYPE_LABELS: Record<EWorkEntityTypeId, string> = {
  [EWorkEntityTypeId.INITIATIVE]: 'Initiative',
  [EWorkEntityTypeId.PROGRAMME]: 'Programme',
  [EWorkEntityTypeId.PROJECT]: 'Project',
  [EWorkEntityTypeId.KEY_ACTIVITY]: 'Key Activity',
};

/**
 * The type ids whose display label contains `term` (case-insensitive, partial).
 * Empty for a blank term or no match — the caller ORs this into a
 * `"typeId" IN (...)` clause, so an empty result simply matches no type.
 */
export function typeIdsMatchingLabel(term: string): EWorkEntityTypeId[] {
  const normalized = term.trim().toLowerCase();
  if (!normalized) {
    return [];
  }

  return (
    Object.keys(WORK_ENTITY_TYPE_LABELS).map(Number) as EWorkEntityTypeId[]
  ).filter((id) =>
    WORK_ENTITY_TYPE_LABELS[id].toLowerCase().includes(normalized),
  );
}

export type TWorkEntitySubstringWhere = {
  sql: string;
  replacements: Record<string, unknown>;
};

/**
 * Parameterized, case-insensitive substring WHERE for the OP Plan Elements tree
 * search: matches the entity **name**, the **responsible** short name
 * (division/department), and the **type** (by resolving the typed label to
 * type ids). References the query aliases `w` (work_entity), `div` (division)
 * and `dep` (department). Returns `null` for an empty/whitespace term.
 */
export function buildWorkEntitySubstringWhere(
  search: string,
): TWorkEntitySubstringWhere | null {
  const term = search.trim().toLowerCase();
  if (!term) {
    return null;
  }

  const clauses = [
    `LOWER(w.name::text) LIKE :searchPattern`,
    `LOWER(div."shortName"::text) LIKE :searchPattern`,
    `LOWER(dep."shortName"::text) LIKE :searchPattern`,
  ];
  const replacements: Record<string, unknown> = { searchPattern: `%${term}%` };

  const typeIds = typeIdsMatchingLabel(term);
  if (typeIds.length) {
    clauses.push(`w."typeId" IN (:typeIds)`);
    replacements.typeIds = typeIds;
  }

  return { sql: `(${clauses.join(' OR ')})`, replacements };
}
