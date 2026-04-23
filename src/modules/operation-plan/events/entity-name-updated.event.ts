import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EDepartmentType } from '@common/enums/department';

export const ENTITY_NAME_UPDATED_EVENT = 'entity.name.updated';

export interface EntityNameUpdatedPayload {
  entityId: number;
  entityType: EOperationPlanEntityType;
  shortName: string;
  fullName: string;
  departmentType?: EDepartmentType;
}
