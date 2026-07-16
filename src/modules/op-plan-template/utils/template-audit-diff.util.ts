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

/** Human labels for the title-format variable tokens. */
const TITLE_TOKEN_LABELS: Record<ETemplateTitleToken, string> = {
  [ETemplateTitleToken.CURRENT_YEAR]: 'Current Year',
  [ETemplateTitleToken.FUTURE_YEAR]: 'Future Year',
  [ETemplateTitleToken.ORG_FULL_NAME]: 'Organisation Full Name',
  [ETemplateTitleToken.ORG_SHORT_NAME]: 'Organisation Short Name',
  [ETemplateTitleToken.ENTITY_TYPE]: 'Entity Type',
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

export const buildTemplateAuditChanges = (
  before: TemplateAuditSnapshot,
  after: TemplateAuditSnapshot,
): IAuditLogChange[] => {
  const changes: IAuditLogChange[] = [];

  // Template Name
  if (str(before.name) !== str(after.name)) {
    changes.push({
      field: 'Template Name — Update',
      oldValue: str(before.name),
      newValue: str(after.name),
    });
  }

  // OP Plan Name Format
  const beforeFormat = renderTitleFormat(before.opPlanTitleFormat);
  const afterFormat = renderTitleFormat(after.opPlanTitleFormat);
  if (beforeFormat !== afterFormat) {
    changes.push({
      field: 'OP Plan Name Format — Update',
      oldValue: beforeFormat,
      newValue: afterFormat,
    });
  }

  // Sections (matched by uid)
  const beforeSections = indexSectionsByUid(before.sections);
  const afterSections = indexSectionsByUid(after.sections);

  for (const [uid, section] of beforeSections) {
    if (!afterSections.has(uid)) {
      changes.push({
        field: `Section: ${sectionName(section)} — Delete`,
        oldValue: '-',
        newValue: '-',
      });
    }
  }
  for (const [uid, aSec] of afterSections) {
    const bSec = beforeSections.get(uid);
    if (!bSec) {
      changes.push({
        field: `Section: ${sectionName(aSec)} — Add`,
        oldValue: '-',
        newValue: '-',
      });
      continue;
    }
    const aName = sectionName(aSec);
    if (num(bSec.order) !== num(aSec.order)) {
      changes.push({
        field: `Section: ${aName} — Move`,
        oldValue: `Position: ${num(bSec.order)}`,
        newValue: `Position: ${num(aSec.order)}`,
      });
    }
    const bName = sectionName(bSec);
    if (bName !== aName) {
      changes.push({
        field: `Section: ${aName} — Rename`,
        oldValue: bName,
        newValue: aName,
      });
    }
    if (bool(bSec.visibleForSubsidiary) !== bool(aSec.visibleForSubsidiary)) {
      changes.push({
        field: `Section: ${aName} — Subsidiary Visibility Update`,
        oldValue: bool(bSec.visibleForSubsidiary),
        newValue: bool(aSec.visibleForSubsidiary),
      });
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
      changes.push({
        field: `Element: ${elementName(item)} — Delete`,
        oldValue: `Section: ${sectionName(section)}`,
        newValue: '-',
      });
    }
  }
  for (const [uid, { item: aItem, section: aSec }] of afterItems) {
    const prev = beforeItems.get(uid);
    if (!prev) {
      changes.push({
        field: `Element: ${elementName(aItem)} — Add`,
        oldValue: '-',
        newValue: `Section: ${sectionName(aSec)}, Position: ${num(aItem.order)}`,
      });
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
      changes.push({
        field: `Element: ${aLabel} — Move`,
        oldValue: `Section: ${sectionName(bSec)}, Position: ${num(bItem.order)}`,
        newValue: `Section: ${sectionName(aSec)}, Position: ${num(aItem.order)}`,
      });
    }
    const bLabel = elementName(bItem);
    if (bLabel !== aLabel) {
      changes.push({
        field: `Element: ${aLabel} — Rename`,
        oldValue: bLabel,
        newValue: aLabel,
      });
    }
    if (bool(bItem.visibleForSubsidiary) !== bool(aItem.visibleForSubsidiary)) {
      changes.push({
        field: `Element: ${aLabel} — Subsidiary Visibility Update`,
        oldValue: bool(bItem.visibleForSubsidiary),
        newValue: bool(aItem.visibleForSubsidiary),
      });
    }
    if (bool(bItem.required) !== bool(aItem.required)) {
      changes.push({
        field: `Element: ${aLabel} — Mandatory/Optional Update`,
        oldValue: bool(bItem.required) ? 'Mandatory' : 'Optional',
        newValue: bool(aItem.required) ? 'Mandatory' : 'Optional',
      });
    }
    if (elementInternallyChanged(bItem, aItem)) {
      changes.push({
        field: `Element: ${aLabel} — Update`,
        oldValue: '-',
        newValue: '-',
      });
    }
  }

  return changes;
};
