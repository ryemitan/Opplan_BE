import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export interface IUserWithoutJoinsResponse {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  employeeId: string;
  assignment: EUserAssignment;
  createdAt: Date;
  updatedAt: Date;
}
