export enum EOperationPlanStatus {
  DRAFT = 'draft',
  DEPARTMENT_REVIEW = 'department_review',
  DIVISION_REVIEW = 'division_review',
  SUBSIDIARY_REVIEW = 'subsidiary_review',
  PLATFORM_ADMINISTRATOR_REVIEW = 'platform_administrator_review',
  EXECUTIVE_REVIEW = 'executive_review',
  CLEARED = 'cleared',
  APPROVED = 'approved',
}

export const PROGRESS_REPORTING_ALLOWED_STATUSES: EOperationPlanStatus[] = [
  EOperationPlanStatus.CLEARED,
  EOperationPlanStatus.EXECUTIVE_REVIEW,
  EOperationPlanStatus.APPROVED,
];
