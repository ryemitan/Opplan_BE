import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export interface IRoleAssignmentBase {
  roleId: number;
  entityId: number;
  entityType: EUserAssignment;
}
