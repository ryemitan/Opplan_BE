import { randomUUID } from 'node:crypto';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import {
  IBudgetCategory,
  IBudgetField,
  IBudgetGroup,
  IBudgetTree,
} from '../interfaces/budget-tree.interface';

/**
 * The single source of truth for the DEFAULT budget structure (the approved
 * "Add Budget Element" AC). Used by:
 *  - creation seed (`getOpPlanPreFilledFields`) → an empty default tree, and
 *  - the budget migration DCR → the same structure, with each field's value
 *    read from the legacy fixed shape via its `legacyPath`.
 *
 * Keeping labels/order/nesting in one place guarantees seeded and migrated plans
 * are byte-identical in structure (only values differ).
 */

interface FieldSpec {
  label: string;
  /** Dot path into the legacy `budgetData` shape this field migrates from. */
  legacyPath: string;
}
interface GroupSpec {
  label: string;
  fields: FieldSpec[];
  /**
   * Dot path to the legacy block whose `uid` this group inherits (migration
   * only), so comments anchored to that legacy uid survive. Absent → fresh uid.
   */
  legacyUidPath?: string;
}
interface CategorySpec {
  kind: EBudgetCategoryKind;
  label: string;
  fields: FieldSpec[];
  groups: GroupSpec[];
  /** Legacy block whose `uid` this category inherits (migration only). */
  legacyUidPath?: string;
}

export const DEFAULT_BUDGET_SPEC: CategorySpec[] = [
  {
    kind: EBudgetCategoryKind.REVENUE,
    label: 'Revenue',
    legacyUidPath: 'revenue',
    groups: [],
    fields: [
      { label: 'Interest Income', legacyPath: 'revenue.interest' },
      { label: 'Fees Income', legacyPath: 'revenue.fees' },
      { label: 'Other Income', legacyPath: 'revenue.other' },
    ],
  },
  {
    kind: EBudgetCategoryKind.EXPENDITURE,
    label: 'Operating Expenditure',
    // Best-effort: the legacy `expenditure` block spanned Operating + Capital,
    // so its uid is carried here (the category holding 4 of its 5 sub-blocks).
    legacyUidPath: 'expenditure',
    fields: [],
    groups: [
      {
        label: 'Salaries & Other Personal Expenses',
        legacyUidPath: 'expenditure.operating',
        fields: [
          {
            label: 'Basic Salaries',
            legacyPath: 'expenditure.operating.salaries',
          },
          {
            label: 'Employee Pension Fund Contingency',
            legacyPath: 'expenditure.operating.pension',
          },
          {
            label: 'Education Grant',
            legacyPath: 'expenditure.operating.education',
          },
          {
            label: 'Medical, Group and Life Insurance Coverage',
            legacyPath: 'expenditure.operating.insurance',
          },
          {
            label: 'Recruitment',
            legacyPath: 'expenditure.operating.recruitment',
          },
          {
            label: 'Housing Allowance',
            legacyPath: 'expenditure.operating.housing',
          },
          { label: 'Home Leave', legacyPath: 'expenditure.operating.leave' },
          {
            label: 'Staff Social Events and Gratuity Scheme',
            legacyPath: 'expenditure.operating.staff',
          },
          {
            label:
              'Other Expenses (Club Membership, Car Rental Allowance and Other Allowances)',
            legacyPath: 'expenditure.operating.other',
          },
        ],
      },
      {
        label: 'Professional Services Fees',
        legacyUidPath: 'expenditure.serviceFee',
        fields: [
          {
            label: 'Subscription to Reuters and Online Publications',
            legacyPath: 'expenditure.serviceFee.subscription',
          },
          { label: 'Audit', legacyPath: 'expenditure.serviceFee.audit' },
          {
            label: 'IT Maintenance and Support Fees',
            legacyPath: 'expenditure.serviceFee.itMaintenance',
          },
          {
            label: 'IT Software Licenses and Internet',
            legacyPath: 'expenditure.serviceFee.itSoftware',
          },
          {
            label: 'Translation and Interpretation',
            legacyPath: 'expenditure.serviceFee.translation',
          },
          { label: 'Legal Fees', legacyPath: 'expenditure.serviceFee.legal' },
          {
            label: 'Launching of New Programmes',
            legacyPath: 'expenditure.serviceFee.launching',
          },
          {
            label: 'Consulting Fees, Initiatives, and Feasibility Studies',
            legacyPath: 'expenditure.serviceFee.consulting',
          },
        ],
      },
      {
        label: 'General',
        legacyUidPath: 'expenditure.general',
        fields: [
          {
            label: 'Office Supplies & Stationery',
            legacyPath: 'expenditure.general.office',
          },
          {
            label: 'Books & Publications',
            legacyPath: 'expenditure.general.books',
          },
          {
            label: 'Printing and Reproduction',
            legacyPath: 'expenditure.general.printing',
          },
          {
            label: 'Contingencies',
            legacyPath: 'expenditure.general.contingencies',
          },
          {
            label: 'Miscellaneous and Other Charges',
            legacyPath: 'expenditure.general.other',
          },
          {
            label: 'Transportation Expenses',
            legacyPath: 'expenditure.general.transportation',
          },
        ],
      },
      {
        label: 'Travel & Meetings',
        legacyUidPath: 'expenditure.travel',
        fields: [
          {
            label: 'Conferences & Seminars',
            legacyPath: 'expenditure.travel.conferences',
          },
          {
            label: 'Business & Other Missions',
            legacyPath: 'expenditure.travel.business',
          },
          {
            label: 'Forums and Seminars',
            legacyPath: 'expenditure.travel.forums',
          },
        ],
      },
    ],
  },
  {
    kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    label: 'Capital Expenditure',
    legacyUidPath: 'expenditure.capital',
    groups: [],
    fields: [
      { label: 'Motor Vehicle', legacyPath: 'expenditure.capital.vehicle' },
      {
        label: 'IT Infrastructure and Telecommunication',
        legacyPath: 'expenditure.capital.it',
      },
      {
        label: 'Furniture, Office Equipment & Computers',
        legacyPath: 'expenditure.capital.equipment',
      },
      { label: 'Software', legacyPath: 'expenditure.capital.software' },
    ],
  },
];

/** Resolves a field's value from its `legacyPath` (migration); `null` = empty. */
export type BudgetValueResolver = (legacyPath: string) => number | null;

/**
 * Resolves the `uid` a node should inherit from its legacy counterpart
 * (migration), or `undefined` to mint a fresh one (creation seed). Called with a
 * node's `legacyUidPath`, or `''` for the budget block root (`budgetData.uid`).
 */
export type BudgetUidResolver = (legacyUidPath: string) => string | undefined;

/** Default resolver — always fresh uids (creation seed, tests). */
const freshUids: BudgetUidResolver = () => undefined;

/** Inherited legacy uid when available, else a fresh UUID. */
const uidFor = (
  legacyUidPath: string | undefined,
  resolveUid: BudgetUidResolver,
): string =>
  (legacyUidPath !== undefined ? resolveUid(legacyUidPath) : undefined) ??
  randomUUID();

const buildField = (
  spec: FieldSpec,
  order: number,
  resolveValue: BudgetValueResolver,
): IBudgetField => ({
  // Legacy leaves never carried a uid, so fields always get a fresh one.
  uid: randomUUID(),
  label: spec.label,
  order,
  value: resolveValue(spec.legacyPath),
});

const buildGroup = (
  spec: GroupSpec,
  order: number,
  resolveValue: BudgetValueResolver,
  resolveUid: BudgetUidResolver,
): IBudgetGroup => ({
  uid: uidFor(spec.legacyUidPath, resolveUid),
  label: spec.label,
  order,
  fields: spec.fields.map((f, i) => buildField(f, i, resolveValue)),
});

const buildCategory = (
  spec: CategorySpec,
  order: number,
  resolveValue: BudgetValueResolver,
  resolveUid: BudgetUidResolver,
): IBudgetCategory => ({
  uid: uidFor(spec.legacyUidPath, resolveUid),
  kind: spec.kind,
  label: spec.label,
  order,
  fields: spec.fields.map((f, i) => buildField(f, i, resolveValue)),
  groups: spec.groups.map((g, i) => buildGroup(g, i, resolveValue, resolveUid)),
});

/**
 * Builds the budget tree. `resolveValue` fills field values; `resolveUid`
 * optionally inherits legacy block/category uids (migration) — defaults to fresh
 * uids everywhere (creation seed). The block root inherits the legacy
 * `budgetData.uid` via the `''` path.
 */
export const buildBudgetTree = (
  resolveValue: BudgetValueResolver,
  resolveUid: BudgetUidResolver = freshUids,
): IBudgetTree => ({
  uid: uidFor('', resolveUid),
  categories: DEFAULT_BUDGET_SPEC.map((c, i) =>
    buildCategory(c, i, resolveValue, resolveUid),
  ),
});

/** The default budget tree with every value empty (`null`) — the creation seed. */
export const buildDefaultBudgetTree = (): IBudgetTree =>
  buildBudgetTree(() => null);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Walks a dot-path (`''` → the source itself); returns the value at that path. */
const readPath = (source: unknown, path: string): unknown =>
  path === ''
    ? source
    : path
        .split('.')
        .reduce<unknown>(
          (o, key) => (isRecord(o) ? o[key] : undefined),
          source,
        );

/** Reads a dot-path (e.g. `expenditure.operating.salaries`) as a number, else null. */
const readLegacyPath = (source: unknown, path: string): number | null => {
  const value = readPath(source, path);
  return typeof value === 'number' ? value : null;
};

/** Reads the `uid` of the legacy block at `path` (`''` = root), if present. */
const readLegacyUid = (source: unknown, path: string): string | undefined => {
  const target = readPath(source, path);
  return isRecord(target) &&
    typeof target.uid === 'string' &&
    target.uid.length > 0
    ? target.uid
    : undefined;
};

/**
 * True for the legacy fixed budget shape (`revenue {…}` / `expenditure {…}`,
 * no `categories`). Used by the migration DCR to decide what to reshape and to
 * stay idempotent — a plan already in the tree shape returns false.
 */
export const isLegacyBudgetData = (budgetData: unknown): boolean =>
  isRecord(budgetData) &&
  !Array.isArray(budgetData.categories) &&
  (isRecord(budgetData.revenue) || isRecord(budgetData.expenditure));

/**
 * Migrates a legacy `budgetData` into the generalized tree, **preserving every
 * value** (read by `legacyPath`) **and the legacy block/category `uid`s** (read
 * by `legacyUidPath`), so comments anchored to those uids survive. Structure
 * (labels, order, nesting) comes from {@link DEFAULT_BUDGET_SPEC}, so a migrated
 * plan is structurally identical to a freshly-seeded default one.
 *
 * Legacy leaves never had uids, so leaf fields still get fresh ones. The legacy
 * `expenditure` block (which spanned both Operating + Capital) has no exact
 * counterpart, so its uid is carried onto the Operating Expenditure category.
 */
export const migrateLegacyBudgetData = (legacy: unknown): IBudgetTree =>
  buildBudgetTree(
    (path) => readLegacyPath(legacy, path),
    (path) => readLegacyUid(legacy, path),
  );
