import { User } from '@common/database/models/user.model';
import { Division } from '@common/database/models/division.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IChangeDivisionRoleAssignment } from '@common/interfaces/division.interface';
import { TDivisionDeleteBlockReason } from '@modules/division/constants/constants';

export type TDivisionResponse = Omit<Division, 'roleAssignments'> & {
  managingDirector: User | null;
  personalAssistant: User[] | [];
  officeManager: User[] | [];
  assignmentsOnUserLevelCount: number;
  /**
   * AOP-6910 AC 13 — render-time delete eligibility for the disabled Delete
   * action + tooltip. Advisory: `DivisionService.deleteById` is authoritative.
   */
  canDelete: boolean;
  deleteBlockReason?: TDivisionDeleteBlockReason;
};

export type TChangeDivisionRoleAssignment = {
  [EUserAssignment.DIVISION]: IChangeDivisionRoleAssignment;
};

export type TDivisionCrrSnapshot = Pick<Division, 'id' | 'shortName'>;
