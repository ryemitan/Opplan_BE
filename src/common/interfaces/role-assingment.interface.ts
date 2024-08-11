import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export interface IMappedAssignments {
  [EUserAssignment.CLUSTER]: string[];
  [EUserAssignment.DEPARTMENT]: string[];
  [EUserAssignment.DIVISION]: string[];
}
