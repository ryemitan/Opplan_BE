import { randomUUID } from 'node:crypto';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import {
  TemplateBudgetCategory,
  TemplateBudgetField,
  TemplateBudgetGroup,
} from '@modules/op-plan-template/types/template-budget.type';

/**
 * The DEFAULT budget blueprint (values-less) served by
 * `GET /op-plan-templates/budget/default-structure` and used by the FE to seed
 * a freshly-added Budget element (AOP-1511, AC #5).
 *
 * This is intentionally SEPARATE from the OP-plan migration/seed
 * `default-budget-tree.util.ts`: that one maps legacy OP-plan data by
 * `legacyPath` (and must keep the old field names for value parity), whereas
 * this is the clean, product-approved starting structure for NEW templates.
 *
 * Two pre-defined categories (Revenue, Operating Expenditure) + the fixed
 * Capital Expenditure. Every call mints fresh uids so each new budget instance
 * is independent.
 */

interface GroupSpec {
  label: string;
  fields: string[];
}
interface CategorySpec {
  kind: EBudgetCategoryKind;
  label: string;
  fields?: string[];
  groups?: GroupSpec[];
}

export const DEFAULT_TEMPLATE_BUDGET_SPEC: CategorySpec[] = [
  {
    kind: EBudgetCategoryKind.REVENUE,
    label: 'Revenue',
    fields: ['Interest Income', 'Fees Income', 'Other Income'],
  },
  {
    kind: EBudgetCategoryKind.EXPENDITURE,
    label: 'Operating Expenditure',
    groups: [
      {
        label: 'Communication',
        fields: [
          'Advertising & publicity',
          "Afreximbank's Publications and reports",
          'Courier',
          'Membership of associations',
          'Sponsorship',
          'Telecommunications and Internet',
          'Telephones',
        ],
      },
      {
        label: 'Fees For Capital Management',
        fields: ['Capital Management Fees'],
      },
      {
        label: 'General Expenses',
        fields: [
          'Bank Charges',
          'Books & publications (Non Afreximbank)',
          'Contingencies',
          'Donations',
          'Launching Of New Branches',
          'Miscellaneous',
          'Office Equipment less than $10,000',
          'Office supplies & stationery',
          'Printing & reproduction',
          'Representation',
          'Transportation expenses',
        ],
      },
      {
        label: 'Information technology costs',
        fields: [
          'IT infrastructure & Maintenance',
          'IT support Fees',
          'Software Maintenance Fees',
          'Software subscriptions and License fees',
        ],
      },
      {
        label: 'Initiatives',
        fields: ['Initiatives'],
      },
      {
        label: 'Insurance',
        fields: [
          'Credit insurance ADMI',
          'Credit insurance Risk Mgt',
          'Insurance',
        ],
      },
      {
        label: 'Maintenance and repairs',
        fields: [
          'Equipment /systems repair & maintenance',
          'Maint. of buildings',
          'Running and maintenance of vehicles',
          'Security and Safety',
          'Utilities (water & electricity)',
        ],
      },
      {
        label: 'Office rent',
        fields: ['Office rent'],
      },
      {
        label: 'Professional services fees',
        fields: [
          'Audit',
          'Consulting Fees',
          'Equity raise fees',
          'Investor Relations Activities',
          'Launching of new programmes',
          'Legal fees',
          'Subscription to Rating Agencies',
          'Subscriptions',
          "Surveys' fees",
          'Translations and Interpretation fees',
        ],
      },
      {
        label: 'Salaries & other pers. exps',
        fields: [
          'Medical Expenses & Life Insurance',
          'Salaries and other personnel expenses',
        ],
      },
      {
        label: 'Trainings',
        fields: [
          'E-learning',
          'Group trainings & Programmes',
          'Individual trainings',
          'Special Learning Programme',
        ],
      },
      {
        label: 'Travel and meetings',
        fields: [
          'Afrexim Forums and Seminars',
          'Annual General meeting',
          'BOD meetings & subcomm',
          'Business travel and Meetings',
          'Factoring Group',
          'Staff Social Events',
          'TRADE FAIR - IATF',
        ],
      },
    ],
  },
  {
    kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    label: 'Capital Expenditure',
    fields: [
      'Afreximbank Africa Trade Center - AATC',
      'Building Enhancements, AUC & Land',
      'IT Equipment & Servers',
      'Motor Vehicles',
      'Office Equipment, Furniture & fittings',
      'Software',
      'Telephone systems and equipment',
      'Vaults and Safes',
    ],
  },
];

const buildField = (label: string, order: number): TemplateBudgetField => ({
  uid: randomUUID(),
  label,
  order,
});

const buildGroup = (spec: GroupSpec, order: number): TemplateBudgetGroup => ({
  uid: randomUUID(),
  label: spec.label,
  order,
  fields: spec.fields.map(buildField),
  groups: [],
});

const buildCategory = (
  spec: CategorySpec,
  order: number,
): TemplateBudgetCategory => ({
  uid: randomUUID(),
  kind: spec.kind,
  label: spec.label,
  order,
  fields: (spec.fields ?? []).map(buildField),
  groups: (spec.groups ?? []).map(buildGroup),
});

/**
 * Builds the default template budget categories with fresh uids and contiguous
 * 0-based `order` at every level. Returned by the default-structure endpoint.
 */
export const buildDefaultTemplateBudget = (): TemplateBudgetCategory[] =>
  DEFAULT_TEMPLATE_BUDGET_SPEC.map(buildCategory);
