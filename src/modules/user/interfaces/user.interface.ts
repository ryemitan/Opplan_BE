import { ERole, EUserRoleCsv } from '@modules/user-role/enums/role.enum';
import {
  EUserAssignment,
  EUserAssignmentForCSVUpload,
} from '@modules/user/enums/user-assignment.enum';

export interface IUserCommon {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface IUserCommonFields extends IUserCommon {
  assignment: EUserAssignment;
}

export interface ICreateUserRequest extends IUserCommonFields {
  roles: ERole[];
  jobTitleId: number;
  assignmentId: number;
}

export interface IAddUsersFromFileResponse {
  success: boolean;
  duplicateEmails?: string[];
  duplicateEmployeeIds?: string[];
  wrongJobTitles?: string[];
  usersAdded: number;
}

export interface IMappedUsersFromCSV extends IUserCommon {
  role: ERole;
  jobTitle: string;
  assignmentType: EUserAssignment;
  assignmentShortName: string;
}

export interface IUploadUserFromCSV {
  'Employee ID': string;
  'First Name': string;
  'Last Name': string;
  Email: string;
  'Job Title': string;
  Assignment: EUserAssignmentForCSVUpload;
  Role: EUserRoleCsv;
}
