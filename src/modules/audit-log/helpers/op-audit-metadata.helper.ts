import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { IAuditLogMetadata } from '@modules/audit-log/interfaces/seq.interface';

export function buildOpAuditMetadata(plan: {
  entityType?: EOperationPlanEntityType;
  entityId?: number;
  _id?: unknown;
  id?: unknown;
}): IAuditLogMetadata {
  const metadata: IAuditLogMetadata = {
    opPlanId: (plan?._id ?? plan?.id ?? '').toString(),
  };

  switch (plan?.entityType) {
    case EOperationPlanEntityType.DIVISION:
      metadata.divisionId = plan.entityId;
      break;
    case EOperationPlanEntityType.DEPARTMENT:
      metadata.departmentId = plan.entityId;
      break;
    case EOperationPlanEntityType.SUBSIDIARY:
      metadata.subsidiaryId = plan.entityId;
      break;
    default:
      break;
  }

  return metadata;
}
