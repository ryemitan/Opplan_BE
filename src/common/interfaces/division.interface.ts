import { Transaction } from 'sequelize';
import { IClusterWithoutJoins } from '@common/interfaces/cluster.interface';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';
import { IUserWithoutJoinsResponse } from '@common/interfaces/user.interface';
import { EDivisionArchiveFilter } from '@modules/division/enums/division-archive-filter.enum';

export interface IDivisionWithoutJoins {
  id: number;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  managingDirectorId?: number;
  hasAnOpPlan: boolean;
  canHasAnOpPlan: boolean;
  // AOP-4875 archiving/conversion state (set once the division is demoted).
  isArchived?: boolean;
  archivedAt?: Date | null;
  convertedToDepartmentId?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDivisionBaseResponse extends IDivisionWithoutJoins {
  cluster: IClusterWithoutJoins;
  departments: IDepartmentBaseResponseWithoutJoins[];
  managingDirector: IUserWithoutJoinsResponse;
  personalAssistant?: IUserWithoutJoinsResponse[];
  officeManager?: IUserWithoutJoinsResponse[];
  createdAt: Date;
  updatedAt: Date;
  assignmentsOnUserLevelCount: number;
  /**
   * AOP-6910 AC 13 — render-time delete eligibility, produced by
   * `divisionMapper`. Deliberately NOT on `IDivisionWithoutJoins`: that shape is
   * reused for *nested* divisions (department/cluster responses), which come
   * from plain Sequelize includes and never pass through the mapper.
   */
  canDelete?: boolean;
  deleteBlockReason?: string;
}

export interface IManipulateDivisionRequest {
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  managingDirectorId?: number;
  personalAssistant?: number[];
  canHasAnOpPlan?: boolean;
  officeManager?: number[];
  workProgramIds?: number[];
}

export interface IChangeDivisionRoleAssignment {
  managingDirectorId?: number;
  personalAssistant?: number[];
  officeManager?: number[];
}

export interface IDivisionByShortName {
  id: number;
  shortName: string;
}

export interface IGetDivisionOPPlanColumnResponse {
  hasAnOpPlan: boolean;
  canHasAnOpPlan: boolean;
  departments: {
    id: number;
  }[];
}

export interface ICountAllDivisionsOptions {
  transaction?: Transaction;
  search?: string;
  idsArr?: number[];
  canGetAllDivisions: boolean;
  /**
   * AOP-7082 AC 12.e — absent means ALL (archived included). Every caller of
   * this count is a selection/summary surface rather than the admin list, so
   * they pin `ACTIVE` explicitly; see `DivisionService.countAllDivisions`.
   */
  archiveStatus?: EDivisionArchiveFilter;
}
