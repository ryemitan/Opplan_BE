export class Entity {
  constructor(attrs: any) {
    Object.assign(this, attrs);
  }
}

export class ActivityPermissionEntity extends Entity {}
export class AssessmentLevelPermissionEntity extends Entity {}
export class ClusterPermissionEntity extends Entity {}
export class DepartmentPermissionEntity extends Entity {}
export class DivisionPermissionEntity extends Entity {}
export class JobTitlePermissionEntity extends Entity {}
export class MeasurePermissionEntity extends Entity {}
export class ObjectivePermissionEntity extends Entity {}
export class OperationPlanPermissionEntity extends Entity {}
export class OperationPlanReviewPermissionEntity extends Entity {}
export class OPActivityDuplicatePermissionEntity extends Entity {}
export class TargetTypePermissionEntity extends Entity {}
export class TierPermissionEntity extends Entity {}
export class UnitPermissionEntity extends Entity {}
export class UserPermissionEntity extends Entity {}
export class ProgressReportingPermissionEntity extends Entity {}
export class SystemSettingsPermissionEntity extends Entity {}
export class UserGuidePermissionEntity extends Entity {}
export class FAQPermissionEntity extends Entity {}
export class WorkProgramPermissionEntity extends Entity {}
export class WorkEntityPermissionEntity extends Entity {}
export class CrrPermissionEntity extends Entity {}
export class SubsidiaryPermissionEntity extends Entity {}
export class AuditLogPermissionEntity extends Entity {}
export class OpPlanTemplatePermissionEntity extends Entity {}

export type PermissionEntity =
  | typeof ActivityPermissionEntity
  | typeof AssessmentLevelPermissionEntity
  | typeof ClusterPermissionEntity
  | typeof DepartmentPermissionEntity
  | typeof DivisionPermissionEntity
  | typeof JobTitlePermissionEntity
  | typeof MeasurePermissionEntity
  | typeof ObjectivePermissionEntity
  | typeof OperationPlanPermissionEntity
  | typeof OperationPlanReviewPermissionEntity
  | typeof TargetTypePermissionEntity
  | typeof TierPermissionEntity
  | typeof UnitPermissionEntity
  | typeof UserPermissionEntity
  | typeof ProgressReportingPermissionEntity
  | typeof SystemSettingsPermissionEntity
  | typeof UserGuidePermissionEntity
  | typeof FAQPermissionEntity
  | typeof OPActivityDuplicatePermissionEntity
  | typeof WorkProgramPermissionEntity
  | typeof WorkEntityPermissionEntity
  | typeof CrrPermissionEntity
  | typeof SubsidiaryPermissionEntity
  | typeof AuditLogPermissionEntity
  | typeof OpPlanTemplatePermissionEntity;
