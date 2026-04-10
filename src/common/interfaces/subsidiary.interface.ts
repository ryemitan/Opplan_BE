import { IClusterWithoutJoins } from '@common/interfaces/cluster.interface';
import { IUserWithoutJoinsResponse } from './user.interface';

export interface ISubsidiaryWithoutJoins {
  id: number;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  hasAnOpPlan: boolean;
  canHasAnOpPlan: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISubsidiaryBaseResponse extends ISubsidiaryWithoutJoins {
  cluster: IClusterWithoutJoins;
  subsidiaryCeo: IUserWithoutJoinsResponse;
  personalAssistant?: IUserWithoutJoinsResponse[];
  officeManager?: IUserWithoutJoinsResponse[];
  createdAt: Date;
  updatedAt: Date;
  assignmentsOnUserLevelCount: number;
}

export interface IManipulateSubsidiaryRequest {
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  canHasAnOpPlan?: boolean;
  workProgramIds?: number[];
  subsidiaryCeoId?: number;
  personalAssistant?: number[];
  officeManager?: number[];
}

export interface IChangeSubsidiaryRoleAssignment {
  subsidiaryCeoId?: number;
  personalAssistant?: number[];
  officeManager?: number[];
}

export interface ISubsidiaryByShortName {
  id: number;
  shortName: string;
}
