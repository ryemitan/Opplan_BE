import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

export interface IMappedAssignments {
  [EUserAssignment.CLUSTER]: string[];
  [EUserAssignment.DEPARTMENT]: string[];
  [EUserAssignment.DIVISION]: string[];
}

export interface IUserRoleAssignment {
  entityType: EOperationPlanEntityType;
  entityId: number;
}
