import { Transaction } from 'sequelize';
import { IClusterWithoutJoins } from '@common/interfaces/cluster.interface';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';
import { IUserWithoutJoinsResponse } from '@common/interfaces/user.interface';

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
}
