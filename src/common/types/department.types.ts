import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  IArchivedRoleSnapshot,
  IChangeDepartmentRoleAssignment,
} from '@common/interfaces/department.interface';
import { User } from '@common/database/models/user.model';
import { Department } from '@common/database/models/department.model';
import { TDepartmentDeleteBlockReason } from '@modules/department/constants/constants';

/**
 * AOP-6910 — the raw provenance columns (`archivedById`, `archivedRoleSnapshot`)
 * and the joined `archivedBy` model are omitted: the mapper replaces them with
 * the shaped `archivedBy` / `archivedRoles` below so the wire carries one
 * representation, not two.
 */
export type TDepartmentResponse = Omit<
  Department,
  'roleAssignments' | 'archivedById' | 'archivedRoleSnapshot' | 'archivedBy'
> & {
  headOfDepartmentOrManagementUnit: User | null;
  personalAssistant: User[] | [];
  officeManager: User[] | [];
  assignmentsOnUserLevelCount: number;
  hasObjectives: boolean;
  /** Who archived the department (AC 12.d); null on live rows. */
  archivedBy: { id: number; fullName: string } | null;
  /** Frozen personnel roles at archive time (AC 12.g); [] on live rows. */
  archivedRoles: IArchivedRoleSnapshot[];
  /** AC 3.a — render-time upgrade eligibility; set by DepartmentService.findAll. */
  canUpgrade?: boolean;
  upgradeBlockReason?: string;
  /** AOP-7082 AC 13 — render-time delete eligibility; derived by the mapper. */
  canDelete: boolean;
  deleteBlockReason?: TDepartmentDeleteBlockReason;
};

export type TChangeDepartmentRoleAssignment = {
  [EUserAssignment.DEPARTMENT]: IChangeDepartmentRoleAssignment;
};

export type TDepartmentCrrSnapshot = Pick<Department, 'id' | 'shortName'>;
