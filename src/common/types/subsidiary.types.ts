import { User } from '@common/database/models/user.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { Subsidiary } from '@common/database/models/subsidiary.model';
import { IChangeSubsidiaryRoleAssignment } from '@common/interfaces/subsidiary.interface';

export type TSubsidiaryResponse = Omit<Subsidiary, 'roleAssignments'> & {
  subsidiaryCeo: User | null;
  personalAssistant: User[] | [];
  officeManager: User[] | [];
  assignmentsOnUserLevelCount: number;
};

export type TChangeSubsidiaryRoleAssignment = {
  [EUserAssignment.SUBSIDIARY]: IChangeSubsidiaryRoleAssignment;
};
