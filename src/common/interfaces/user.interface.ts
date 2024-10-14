import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export interface IUserByEmail {
  id: number;
  email: string;
}

export interface IUserByEmployeeId {
  id: number;
  employeeId: string;
}

export interface IUserWithoutJoinsResponse extends IUserByEmail {
  firstName: string;
  lastName: string;
  employeeId: string;
  assignment: EUserAssignment;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserToSave {
  email: string;
  firstName: string;
  lastName: string;
  employeeId: string;
  jobTitleId: number;
  isActive: boolean;
}
