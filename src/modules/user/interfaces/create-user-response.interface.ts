import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export interface ICreateUserResponse {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  employeeId: string;
  jobTitleId: number;
  updatedAt: Date;
  createdAt: Date;
  roles: ICreatedUserRoleResponse[];
}

export interface ICreatedUserRoleResponse {
  assignment: EUserAssignment;
  assignmentId: number;
  role: ERole;
}
