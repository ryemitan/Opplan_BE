import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IChangeDepartmentRoleAssignment } from '@common/interfaces/department.interface';
import { User } from '@common/database/models/user.model';
import { Department } from '@common/database/models/department.model';

export type TDepartmentResponse = Omit<Department, 'roleAssignments'> & {
  headOfDepartmentOrManagementUnit: User | null;
  personalAssistant: User[] | [];
  officeManager: User[] | [];
  assignmentsOnUserLevelCount: number;
  hasObjectives: boolean;
};

export type TChangeDepartmentRoleAssignment = {
  [EUserAssignment.DEPARTMENT]: IChangeDepartmentRoleAssignment;
};

export type TDepartmentCrrSnapshot = Pick<Department, 'id' | 'shortName'>;
