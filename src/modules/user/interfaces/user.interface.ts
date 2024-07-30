import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export interface ICreateUserRequest {
  firstName: string;
  lastName: string;
  email: string;
  employeeId: string;
  assignment: EUserAssignment;
  assignmentId: number;
  roles: ERole[];
  jobTitleId: number;
}

export interface IAddUsersFromFileResponse {
  success: boolean;
  duplicateEmails: string[];
  usersAdded: number;
}
