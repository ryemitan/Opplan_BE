import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { IClusterBaseResponse } from '@common/interfaces/cluster.interface';
import { EDepartmentType } from '@common/enums/department';
import { IDivisionWithoutJoins } from '@common/interfaces/division.interface';
import { IUserWithoutJoinsResponse } from '@common/interfaces/user.interface';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EDepartmentArchiveFilter } from '@modules/department/enums/department-archive-filter.enum';
import { Transaction } from 'sequelize';

/**
 * AOP-6910 AC 12.g — one frozen personnel row captured when a department is
 * archived by an upgrade. Stored as JSONB on `department.archivedRoleSnapshot`.
 *
 * Display-only. `fullName` is denormalised on purpose: the snapshot must keep
 * reading correctly even if the user is later renamed or deleted, and it is
 * never used to resolve permissions.
 */
export interface IArchivedRoleSnapshot {
  userId: number;
  fullName: string;
  role: ERole;
}

export interface IDepartmentBaseResponseWithoutJoins {
  id: number;
  type?: EDepartmentType;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  divisionId?: number;
  headOfDepartmentOrManagementUnitId?: number;
  hasAnOpPlan: boolean;
  canHasAnOpPlan: boolean;
  // AOP-4875 archiving/conversion state (set once the department is promoted).
  isArchived?: boolean;
  archivedAt?: Date | null;
  convertedToDivisionId?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * The mapped department shape. Nested departments in cluster / division /
 * objective / user responses use `IDepartmentBaseResponseWithoutJoins` instead:
 * they come from plain Sequelize includes, so they carry neither the joined
 * `archivedBy` nor the service-computed `canUpgrade`.
 */
export interface IDepartmentBaseResponse
  extends IDepartmentBaseResponseWithoutJoins {
  headOfDepartmentOrManagementUnit: IUserWithoutJoinsResponse;
  cluster: IClusterBaseResponse;
  division: IDivisionWithoutJoins;
  personalAssistant?: IUserWithoutJoinsResponse[];
  officeManager?: IUserWithoutJoinsResponse[];
  assignmentsOnUserLevelCount: number;
  // AOP-6910 archive provenance (AC 12.d / 12.g), shaped by `departmentMapper`.
  // The raw `archivedById` / `archivedRoleSnapshot` columns are NOT on the wire
  // here. `archivedBy` is null and `archivedRoles` is [] on live rows, and also
  // on rows archived before the provenance migration (no backfill).
  archivedBy?: { id: number; fullName: string } | null;
  archivedRoles?: IArchivedRoleSnapshot[];
  // AC 3.a render-time upgrade eligibility — list responses only.
  canUpgrade?: boolean;
  upgradeBlockReason?: string;
  /**
   * AOP-7082 AC 13 render-time delete eligibility. Optional here, unlike on
   * `TDepartmentResponse`, because this interface is also reused for *nested*
   * departments (cluster/division/objective responses), which come from plain
   * Sequelize includes and never pass through the mapper.
   */
  canDelete?: boolean;
  deleteBlockReason?: string;
}

export interface IChangeDepartmentRoleAssignment {
  headOfDepartmentOrManagementUnitId?: number;
  personalAssistant?: number[];
  officeManager?: number[];
}

export interface IDepartmentByShortName {
  id: number;
  shortName: string;
}

export interface ICountAllDepartmentsOptions {
  transaction?: Transaction;
  search?: string;
  idsArr?: number[];
  /** See `IFindAndCountAllDepartmentsOptions.objectiveRung` (AOP-7083). */
  objectiveRung?: EObjectiveRung;
  canGetAllDepartments: boolean;
  /** AOP-6910: must mirror the rows query's filter or the count drifts. */
  archiveStatus?: EDepartmentArchiveFilter;
}
