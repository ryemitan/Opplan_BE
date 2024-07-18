import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export interface ICreateUserRequest {
  firstName: string;
  lastName: string;
  email: string;
  employeeId: string;
  assignment: EUserAssignment;
}

export interface IAddUsersFromFileResponse {
  success: boolean;
  duplicateEmails: string[];
  usersAdded: number;
}
