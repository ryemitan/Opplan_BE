import { User } from '@common/database/models/user.model';
import { Division } from '@common/database/models/division.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IChangeDivisionRoleAssignment } from '@common/interfaces/division.interface';

export type TDivisionResponse = Omit<Division, 'roleAssignments'> & {
  managingDirector: User | null;
  personalAssistant: User[] | [];
  officeManager: User[] | [];
  assignmentsOnUserLevelCount: number;
};

export type TChangeDivisionRoleAssignment = {
  [EUserAssignment.DIVISION]: IChangeDivisionRoleAssignment;
};

export type TDivisionCrrSnapshot = Pick<Division, 'id' | 'shortName'>;
