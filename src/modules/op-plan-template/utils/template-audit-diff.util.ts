import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';
import { compareObjects } from '@common/helpers/object.helper';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';

/**
 * Builds the "Template Updated" audit change list (AOP-6692) by classifying a
 * before/after template diff into the BA-specified change table — Change Area
 * × Change Type × Old × New — folded onto `IAuditLogChange` as
 * `field = "<Area> — <Type>"`, `oldValue`, `newValue`. Sections and elements
 * are matched by their stable `uid` (never array index), so a rename reads as
 * Rename, not delete+add. Inputs are the loose stored template blobs.
 */

type Loose = Record<string, unknown>;

export type TemplateAuditSnapshot = {
  name?: unknown;
  opPlanTitleFormat?: unknown;
  sections?: unknown;
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
const bool = (v: unknown): boolean => v === true;
const asArray = (v: unknown): Loose[] =>
  Array.isArray(v) ? (v as Loose[]) : [];

/**
 * Value-cell placeholder. An empty/absent side of a value change renders as
 * `-`, matching the placeholder Add/Delete rows already use — so a "was empty
 * → now set" row (e.g. an OP Plan Name Format set for the first time) never
 * shows a blank cell next to `-` placeholders elsewhere in the same table.
 */
const orDash = (v: string): string => (v.trim() === '' ? '-' : v);

/** Human labels for the title-format variable tokens. */
const TITLE_TOKEN_LABELS: Record<ETemplateTitleToken, string> = {
  [ETemplateTitleToken.CURRENT_YEAR]: 'Current Year',
  [ETemplateTitleToken.FUTURE_YEAR]: 'Future Year',
  [ETemplateTitleToken.ORG_FULL_NAME]: 'Organisation Full Name',
  [ETemplateTitleToken.ORG_SHORT_NAME]: 'Organisation Short Name',
  [ETemplateTitleToken.ENTITY_TYPE]: 'Entity Type',
  [ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES]:
    'Assigned Entity Short Names',
};

/** Human display name per element type — logs are read by bank staff, never slugs. */
export const TEMPLATE_ELEMENT_LABELS: Record<string, string> = {
  [ETemplateItemType.SUBSECTION]: 'Subsection Name',
  [ETemplateItemType.TEXT_AREA]: 'Text Area',
  [ETemplateItemType.TABLE]: 'Table',
  [ETemplateItemType.BUDGET]: 'Budget',
  [ETemplateItemType.KEY_PROCESSES]: 'Key Processes Table',
  [ETemplateItemType.OP_PLAN_ELEMENTS]: 'OP Plan Elements',
  [ETemplateItemType.MANPOWER_TABLE]: 'Manpower Table',
  [ETemplateItemType.RISKS_MITIGANTS_TABLE]: 'Risks and Mitigants Table',
  [ETemplateItemType.WORK_PROGRAMMES]: 'Work Programmes',
  [ETemplateItemType.ADD_FIELD]: '+ Add Field',
};

/** Renders a `titleFormat` segment array to a readable string with `{Token}` variables. */
export const renderTitleFormat = (format: unknown): string =>
  asArray(format)
    .map((seg) =>
      str(seg.kind) === 'token'
        ? `{${TITLE_TOKEN_LABELS[seg.token as ETemplateTitleToken] ?? str(seg.token)}}`
        : str(seg.value),
    )
    .join('');

const sectionName = (section: Loose): string =>
  renderTitleFormat(section.titleFormat) || 'Untitled Section';

const elementName = (item: Loose): string =>
  str(item.label).trim() ||
  TEMPLATE_ELEMENT_LABELS[str(item.type)] ||
  str(item.type) ||
  'Element';

const indexSectionsByUid = (sections: unknown): Map<string, Loose> => {
  const map = new Map<string, Loose>();
  for (const section of asArray(sections)) {
    const uid = str(section.uid);
    if (uid) {
      map.set(uid, section);
    }
  }
  return map;
};

const indexItemsByUid = (
  sections: unknown,
): Map<string, { item: Loose; section: Loose }> => {
  const map = new Map<string, { item: Loose; section: Loose }>();
  for (const section of asArray(sections)) {
    for (const item of asArray(section.items)) {
      const uid = str(item.uid);
      if (uid) {
        map.set(uid, { item, section });
      }
    }
  }
  return map;
};

/**
 * Position of each shared element within its section, counting only elements
 * present in BOTH snapshots. The FE serializes item `order` as its array
 * index + 1, so a delete/insert re-compacts every following sibling's `order`;
 * ranking over the shared set means such a shift does NOT read as a Move — only
 * a genuine reorder (rank change) or a section change does. uid → {sectionUid, rank}.
 */
const rankSharedItems = (
  index: Map<string, { item: Loose; section: Loose }>,
  sharedUids: Set<string>,
): Map<string, { sectionUid: string; rank: number }> => {
  const bySection = new Map<string, { uid: string; order: number }[]>();
  for (const uid of sharedUids) {
    const entry = index.get(uid);
    if (!entry) {
      continue;
    }
    const sectionUid = str(entry.section.uid);
    const list = bySection.get(sectionUid) ?? [];
    list.push({ uid, order: num(entry.item.order) });
    bySection.set(sectionUid, list);
  }
  const ranks = new Map<string, { sectionUid: string; rank: number }>();
  for (const [sectionUid, list] of bySection) {
    list.sort((a, b) => a.order - b.order);
    list.forEach(({ uid }, rank) => ranks.set(uid, { sectionUid, rank }));
  }
  return ranks;
};

// Item dimensions reported as their own change types; everything else on an
// item (categories, columns, predefinedText, …) is the "internal Update" catch-all.
const HANDLED_ITEM_KEYS = new Set([
  'type',
  'order',
  'label',
  'required',
  'visibleForSubsidiary',
]);

const elementInternallyChanged = (before: Loose, after: Loose): boolean => {
  const strip = (item: Loose): Loose =>
    Object.fromEntries(
      Object.entries(item).filter(([key]) => !HANDLED_ITEM_KEYS.has(key)),
    );
  // compareObjects already ignores volatile keys (`uid`, `_id`, timestamps, …).
  return compareObjects(strip(before), strip(after)).length > 0;
};

/**
 * Change types, matching the BA "Change Type" column verbatim. Emitted on the
 * `IAuditLogChange.changeType` field, kept separate from the "Change Area"
 * (`field`) so the FE renders a 4-column table (Area | Type | Old | New)
 * without parsing a composite string.
 */
const ChangeType = {
  UPDATE: 'Update',
  ADD: 'Add',
  MOVE: 'Move',
  RENAME: 'Rename',
  DELETE: 'Delete',
  SUBSIDIARY_VISIBILITY: 'Subsidiary Visibility Update',
  MANDATORY_OPTIONAL: 'Mandatory/Optional Update',
} as const;

export const buildTemplateAuditChanges = (
  before: TemplateAuditSnapshot,
  after: TemplateAuditSnapshot,
): IAuditLogChange[] => {
  const changes: IAuditLogChange[] = [];
  const push = (
    field: string,
    changeType: string,
    oldValue: unknown,
    newValue: unknown,
  ): void => {
    changes.push({ field, changeType, oldValue, newValue });
  };

  // Template Name
  if (str(before.name) !== str(after.name)) {
    push(
      'Template Name',
      ChangeType.UPDATE,
      orDash(str(before.name)),
      orDash(str(after.name)),
    );
  }

  // OP Plan Name Format
  const beforeFormat = renderTitleFormat(before.opPlanTitleFormat);
  const afterFormat = renderTitleFormat(after.opPlanTitleFormat);
  if (beforeFormat !== afterFormat) {
    push(
      'OP Plan Name Format',
      ChangeType.UPDATE,
      orDash(beforeFormat),
      orDash(afterFormat),
    );
  }

  // Sections (matched by uid)
  const beforeSections = indexSectionsByUid(before.sections);
  const afterSections = indexSectionsByUid(after.sections);

  for (const [uid, section] of beforeSections) {
    if (!afterSections.has(uid)) {
      // Per the BA spec, a section Delete carries no position — only Move does.
      push(`Section: ${sectionName(section)}`, ChangeType.DELETE, '-', '-');
    }
  }
  for (const [uid, aSec] of afterSections) {
    const bSec = beforeSections.get(uid);
    if (!bSec) {
      // Per the BA spec, a section Add carries no position — only Move does.
      push(`Section: ${sectionName(aSec)}`, ChangeType.ADD, '-', '-');
      continue;
    }
    const aName = sectionName(aSec);
    if (num(bSec.order) !== num(aSec.order)) {
      push(
        `Section: ${aName}`,
        ChangeType.MOVE,
        `Position: ${num(bSec.order)}`,
        `Position: ${num(aSec.order)}`,
      );
    }
    const bName = sectionName(bSec);
    if (bName !== aName) {
      push(`Section: ${aName}`, ChangeType.RENAME, bName, aName);
    }
    if (bool(bSec.visibleForSubsidiary) !== bool(aSec.visibleForSubsidiary)) {
      push(
        `Section: ${aName}`,
        ChangeType.SUBSIDIARY_VISIBILITY,
        bool(bSec.visibleForSubsidiary),
        bool(aSec.visibleForSubsidiary),
      );
    }
  }

  // Elements (matched by uid, across sections)
  const beforeItems = indexItemsByUid(before.sections);
  const afterItems = indexItemsByUid(after.sections);
  const sharedItemUids = new Set(
    [...beforeItems.keys()].filter((uid) => afterItems.has(uid)),
  );
  const beforeItemRanks = rankSharedItems(beforeItems, sharedItemUids);
  const afterItemRanks = rankSharedItems(afterItems, sharedItemUids);

  for (const [uid, { item, section }] of beforeItems) {
    if (!afterItems.has(uid)) {
      push(
        `Element: ${elementName(item)}`,
        ChangeType.DELETE,
        `Section: ${sectionName(section)}`,
        '-',
      );
    }
  }
  for (const [uid, { item: aItem, section: aSec }] of afterItems) {
    const prev = beforeItems.get(uid);
    if (!prev) {
      push(
        `Element: ${elementName(aItem)}`,
        ChangeType.ADD,
        '-',
        `Section: ${sectionName(aSec)}, Position: ${num(aItem.order)}`,
      );
      continue;
    }
    const { item: bItem, section: bSec } = prev;
    const aLabel = elementName(aItem);

    const beforeRank = beforeItemRanks.get(uid);
    const afterRank = afterItemRanks.get(uid);
    const moved =
      !!beforeRank &&
      !!afterRank &&
      (beforeRank.sectionUid !== afterRank.sectionUid ||
        beforeRank.rank !== afterRank.rank);
    if (moved) {
      push(
        `Element: ${aLabel}`,
        ChangeType.MOVE,
        `Section: ${sectionName(bSec)}, Position: ${num(bItem.order)}`,
        `Section: ${sectionName(aSec)}, Position: ${num(aItem.order)}`,
      );
    }
    const bLabel = elementName(bItem);
    if (bLabel !== aLabel) {
      push(`Element: ${aLabel}`, ChangeType.RENAME, bLabel, aLabel);
    }
    if (bool(bItem.visibleForSubsidiary) !== bool(aItem.visibleForSubsidiary)) {
      push(
        `Element: ${aLabel}`,
        ChangeType.SUBSIDIARY_VISIBILITY,
        bool(bItem.visibleForSubsidiary),
        bool(aItem.visibleForSubsidiary),
      );
    }
    if (bool(bItem.required) !== bool(aItem.required)) {
      push(
        `Element: ${aLabel}`,
        ChangeType.MANDATORY_OPTIONAL,
        bool(bItem.required) ? 'Mandatory' : 'Optional',
        bool(aItem.required) ? 'Mandatory' : 'Optional',
      );
    }
    if (elementInternallyChanged(bItem, aItem)) {
      push(`Element: ${aLabel}`, ChangeType.UPDATE, '-', '-');
    }
  }

  return changes;
};
