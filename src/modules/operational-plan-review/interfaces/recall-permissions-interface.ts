import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ERecallPermissionType } from '@modules/operational-plan-review/enums/recall-permissions.enum';

export interface IRecallRoleConfig {
  roles: ERole[];
  entityType?: EUserAssignment;
  entityIdField?: 'departmentId' | 'divisionId' | 'subsidiaryId';
}

export interface IRecallStageConfig {
  [ERecallPermissionType.DEPARTMENT_ROLES]?: IRecallRoleConfig;
  [ERecallPermissionType.DIVISION_ROLES]?: IRecallRoleConfig;
  [ERecallPermissionType.GLOBAL_ROLES]?: IRecallRoleConfig;
  [ERecallPermissionType.SUBSIDIARY_ROLES]?: IRecallRoleConfig;
}
