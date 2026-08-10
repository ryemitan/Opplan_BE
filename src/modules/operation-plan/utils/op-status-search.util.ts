import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';

/**
 * Display labels shown in the UI for each OP plan status. OP search (AOP-6898)
 * matches the label the user sees (e.g. "Department Review"), not the raw
 * stored enum token (`department_review`). Keep this map in sync with
 * EOperationPlanStatus — a new status without an entry here is silently
 * unsearchable (covered by the util spec).
 */
export const OP_STATUS_LABELS: Record<EOperationPlanStatus, string> = {
  [EOperationPlanStatus.DRAFT]: 'Draft',
  [EOperationPlanStatus.DEPARTMENT_REVIEW]: 'Department Review',
  [EOperationPlanStatus.DIVISION_REVIEW]: 'Division Review',
  [EOperationPlanStatus.SUBSIDIARY_REVIEW]: 'Subsidiary Review',
  [EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW]:
    'Platform Administrator Review',
  [EOperationPlanStatus.EXECUTIVE_REVIEW]: 'Executive Review',
  [EOperationPlanStatus.CLEARED]: 'Cleared',
  [EOperationPlanStatus.APPROVED]: 'Approved',
};

/**
 * The status enum values whose display label contains `term`
 * (case-insensitive, partial). Returns `[]` for an empty/whitespace term or
 * when nothing matches — the caller ANDs this into a `status: { $in }` clause,
 * so an empty result simply matches no status.
 */
export function statusesMatchingLabel(term: string): EOperationPlanStatus[] {
  const normalized = term.trim().toLowerCase();
  if (!normalized) {
    return [];
  }

  return (Object.keys(OP_STATUS_LABELS) as EOperationPlanStatus[]).filter(
    (status) => OP_STATUS_LABELS[status].toLowerCase().includes(normalized),
  );
}
