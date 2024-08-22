import { IClusterWithoutJoins } from '@common/interfaces/cluster.interface';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';
import { IUserWithoutJoinsResponse } from '@common/interfaces/user.interface';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';

export interface IDivisionWithoutJoins {
  id: number;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  managingDirectorId?: number;
  hasAnOpPlan?: boolean;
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
  hasAnOpPlan?: boolean;
  officeManager?: number[];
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
  departments: {
    id: number;
  }[];
}
