import { EOperationPlanSubsectionEntityType } from '@common/enums/operation-plan.enum';

/**
 * Depth-independent flattening of the OP-plan entities hierarchy into the flat
 * dashboard rows (`dashboard_data` steps, `dashboard_items_data` items).
 *
 * Replaces the previous hand-unrolled aggregation "ladders" in
 * `operation-plan.repository.ts` (layer1..4 for steps, layer1..3 for items),
 * which matched a STEP/item only at a **fixed** nesting depth and silently
 * dropped anything deeper (AOP-6797: a `Department → Initiative → Programme →
 * Project → Key Activity → Step` branch puts the STEP at depth 6, past the
 * depth-5 ladder ceiling, so its rows never reached Postgres).
 *
 * The tree is walked recursively here, so a STEP/item is captured **regardless
 * of nesting depth**. `total_expenses` stays computed in the aggregation
 * (plan-level, budget-derived) and is passed through per plan — this util only
 * takes over the fragile depth-dependent extraction.
 *
 * Row shapes below reproduce the previous aggregation `$project` outputs exactly
 * (same keys, same `$ifNull` defaults — note steps default `step_status` to
 * `'incomplete'` while items default `object_status` to `'incompleted'`, both
 * preserved verbatim), so `OperationPlanService.updateDashBoardData` maps them
 * to Postgres columns unchanged.
 */

const { INITIATIVE, PROGRAMME, PROJECT, ACTIVITY, STEP, DEPARTMENT } =
  EOperationPlanSubsectionEntityType;

/** Item node types (Initiative/Programme/Project/Activity), matched as items. */
const ITEM_TYPES: ReadonlySet<unknown> = new Set([
  INITIATIVE,
  PROGRAMME,
  PROJECT,
  ACTIVITY,
]);

/** Numeric item type → the string label the dashboard stores (was a `$switch`). */
const ITEM_TYPE_LABEL: Record<number, ItemTypeLabel> = {
  [INITIATIVE]: 'INITIATIVE',
  [PROGRAMME]: 'PROGRAMME',
  [PROJECT]: 'PROJECT',
  [ACTIVITY]: 'ACTIVITY',
};

/** Anything with a `toString()` (the plan `_id` — an ObjectId or its string). */
type PlanId = { toString(): string };
/** Date-constructible value (the mapping does `x ? new Date(x) : undefined`). */
type DateLike = string | number | Date | null;
/** The item-node type labels the dashboard stores. */
type ItemTypeLabel = 'INITIATIVE' | 'PROGRAMME' | 'PROJECT' | 'ACTIVITY';

/** One node in the objectives→activities→steps hierarchy (loose stored shape). */
export interface DashboardHierarchyNode {
  type?: number | string;
  id?: number | string | null;
  item?: { id?: number | string | null; name?: string | null } | null;
  info?: { status?: string | null; budgetSpent?: number | null } | null;
  budget?: number | null;
  manpower?: { id?: unknown }[] | null;
  timeline?: number | null;
  targetDate?: DateLike;
  tierTrackingLevel?: { title?: string }[] | null;
  description?: string | null;
  children?: DashboardHierarchyNode[] | null;
}

/** Per-plan projection produced by the dashboard aggregation (input to flatten). */
export interface DashboardPlanProjection {
  _id: PlanId;
  createdAt?: DateLike;
  status?: string;
  title?: string;
  year?: number;
  entityType?: string;
  entityId?: number;
  entities?: DashboardHierarchyNode[] | null;
  total_expenses?: number;
}

export interface DashboardStepRow {
  opplan_id: PlanId;
  created_at?: DateLike;
  status?: string;
  title?: string;
  year?: number;
  entity_type?: string;
  entity_id?: number;
  department_id: number | null;
  total_expenses: number;
  tier?: { title?: string }[] | null;
  activity_id: number | string | null;
  step_name: string | null;
  step_status: string;
  step_budget: number | null;
  step_id: number | string | null;
  budget_spent: number;
  manpower: { id?: unknown }[];
  timeline: number | null;
  target_date: DateLike;
}

export interface DashboardItemRow {
  opplan_id: PlanId;
  created_at?: DateLike;
  status?: string;
  title?: string;
  year?: number;
  entity_type?: string;
  entity_id?: number;
  department_id: number | null;
  parent_object_id: number | string | null;
  object_id: number | string | null;
  object_name: string | null;
  tier?: { title?: string }[] | null;
  object_status: string;
  object_budget: number | null;
  type: ItemTypeLabel;
  step_count: number | null;
}

const basePlanFields = (plan: DashboardPlanProjection) => ({
  opplan_id: plan._id,
  created_at: plan.createdAt,
  status: plan.status,
  title: plan.title,
  year: plan.year,
  entity_type: plan.entityType,
  entity_id: plan.entityId,
});

/** `department_id` comes from the ROOT entity when it is a Department node. */
const rootDepartmentId = (root: DashboardHierarchyNode): number | null =>
  root.type === DEPARTMENT && typeof root.id === 'number' ? root.id : null;

/**
 * Flattens every STEP node in every plan's entities tree into a dashboard step
 * row, at any depth. `activity_id` is the step's immediate parent (the owning
 * Key Activity); `department_id` is the root ancestor when it is a Department.
 */
export const flattenDashboardSteps = (
  plans: DashboardPlanProjection[],
): DashboardStepRow[] => {
  const rows: DashboardStepRow[] = [];
  for (const plan of plans) {
    const base = basePlanFields(plan);
    for (const root of plan.entities ?? []) {
      const departmentId = rootDepartmentId(root);
      const visit = (
        node: DashboardHierarchyNode,
        parent: DashboardHierarchyNode | null,
      ): void => {
        if (node.type === STEP) {
          rows.push({
            ...base,
            department_id: departmentId,
            total_expenses: plan.total_expenses ?? 0,
            tier: node.tierTrackingLevel ?? null,
            activity_id: parent?.item?.id ?? null,
            step_name: node.description ?? null,
            step_status: node.info?.status ?? 'incomplete',
            step_budget: node.budget ?? null,
            step_id: node.item?.id ?? null,
            budget_spent: node.info?.budgetSpent ?? 0,
            manpower: node.manpower ?? [],
            timeline: node.timeline ?? 0,
            target_date: node.targetDate ?? null,
          });
        }
        for (const child of node.children ?? []) {
          visit(child, node);
        }
      };
      visit(root, null);
    }
  }
  return rows;
};

/**
 * Flattens every item node (Initiative/Programme/Project/Activity) in every
 * plan's entities tree into a dashboard item row, at any depth. `step_count` is
 * the count of direct STEP children for Activity nodes (null otherwise), and
 * `parent_object_id` is the immediate parent item's id (null at the top or under
 * a Department root, which carries no `item`).
 */
export const flattenDashboardItems = (
  plans: DashboardPlanProjection[],
): DashboardItemRow[] => {
  const rows: DashboardItemRow[] = [];
  for (const plan of plans) {
    const base = basePlanFields(plan);
    for (const root of plan.entities ?? []) {
      const departmentId = rootDepartmentId(root);
      const visit = (
        node: DashboardHierarchyNode,
        parent: DashboardHierarchyNode | null,
      ): void => {
        if (ITEM_TYPES.has(node.type)) {
          const stepCount =
            node.type === ACTIVITY
              ? (node.children ?? []).filter((c) => c.type === STEP).length
              : null;
          rows.push({
            ...base,
            department_id: departmentId,
            parent_object_id: parent?.item?.id ?? null,
            object_id: node.item?.id ?? null,
            object_name: node.item?.name ?? null,
            tier: node.tierTrackingLevel ?? null,
            object_status: node.info?.status ?? 'incompleted',
            object_budget: node.budget ?? null,
            type: ITEM_TYPE_LABEL[node.type as number],
            step_count: stepCount,
          });
        }
        for (const child of node.children ?? []) {
          visit(child, node);
        }
      };
      visit(root, null);
    }
  }
  return rows;
};
