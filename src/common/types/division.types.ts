import { User } from '@common/database/models/user.model';
import { Division } from '@common/database/models/division.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IChangeDivisionRoleAssignment } from '@common/interfaces/division.interface';
import { IArchivedRoleSnapshot } from '@common/interfaces/department.interface';
import {
  TDivisionDeleteBlockReason,
  TDivisionDowngradeBlockReason,
} from '@modules/division/constants/constants';

/**
 * AOP-7082 — the raw provenance columns (`archivedById`, `archivedRoleSnapshot`)
 * and the joined `archivedBy` model are omitted: the mapper replaces them with
 * the shaped `archivedBy` / `archivedRoles` below so the wire carries one
 * representation, not two. Mirrors `TDepartmentResponse`.
 */
export type TDivisionResponse = Omit<
  Division,
  'roleAssignments' | 'archivedById' | 'archivedRoleSnapshot' | 'archivedBy'
> & {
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
  /**
   * AOP-7082 AC 12.d / 12.g — archive provenance, shaped. `null` / `[]` on live
   * rows so the FE need not branch on `isArchived`.
   */
  archivedBy: { id: number; fullName: string } | null;
  archivedRoles: IArchivedRoleSnapshot[];
  /**
   * AOP-7082 AC 3 — render-time downgrade eligibility for the disabled
   * "Downgrade to Department" action + tooltip. Advisory:
   * `EntityConversionService.convertDivisionToDepartment` is authoritative.
   *
   * **List responses only** — set by `DivisionService.findAll` via
   * `withDowngradeEligibility`. Optional because `findById` returns the mapper
   * output directly and does not compute eligibility, so the detail route omits
   * the pair. Same shape as `TDepartmentResponse.canUpgrade`.
   */
  canDowngrade?: boolean;
  downgradeBlockReason?: TDivisionDowngradeBlockReason;
};

export type TChangeDivisionRoleAssignment = {
  [EUserAssignment.DIVISION]: IChangeDivisionRoleAssignment;
};

export type TDivisionCrrSnapshot = Pick<Division, 'id' | 'shortName'>;
