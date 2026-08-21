import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { IClusterBaseResponse } from '@common/interfaces/cluster.interface';
import { EDepartmentType } from '@common/enums/department';
import { IDivisionWithoutJoins } from '@common/interfaces/division.interface';
import { IUserWithoutJoinsResponse } from '@common/interfaces/user.interface';
import { Transaction } from 'sequelize';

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

export interface IDepartmentBaseResponse
  extends IDepartmentBaseResponseWithoutJoins {
  headOfDepartmentOrManagementUnit: IUserWithoutJoinsResponse;
  cluster: IClusterBaseResponse;
  division: IDivisionWithoutJoins;
  personalAssistant?: IUserWithoutJoinsResponse[];
  officeManager?: IUserWithoutJoinsResponse[];
  assignmentsOnUserLevelCount: number;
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
}
