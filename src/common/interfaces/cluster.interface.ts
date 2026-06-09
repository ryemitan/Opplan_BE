import { IDivisionWithoutJoins } from '@common/interfaces/division.interface';
import { IUserWithoutJoinsResponse } from '@common/interfaces/user.interface';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';

export interface IManipulateClusterRequest {
  shortName: string;
  fullName: string;
  executive: number;
  personalAssistant: number[];
  specialAssistant: number[];
  delegatedAuthority: number[];
  officeManager?: number[];
  reportsToAnotherCluster?: boolean;
  reportingToClusterId?: number | null;
}

export interface IClusterReportingToSummary {
  id: number;
  shortName: string;
  fullName: string;
}

export interface IClusterWithoutJoins {
  id: number;
  executiveId: number;
  shortName?: string;
  fullName?: string;
  reportingToClusterId?: number | null;
  reportingTo?: IClusterReportingToSummary | null;
  isPresidentialCluster?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IClusterBaseResponse extends IClusterWithoutJoins {
  personalAssistant?: IUserWithoutJoinsResponse[];
  specialAssistant?: IUserWithoutJoinsResponse[];
  delegatedAuthority?: IUserWithoutJoinsResponse[];
  officeManager?: IUserWithoutJoinsResponse[];
  executive?: IUserWithoutJoinsResponse;
  divisions?: IDivisionWithoutJoins;
  departments?: IDepartmentBaseResponseWithoutJoins;
}

export interface IChangeClusterRoleAssignment {
  executive?: number;
  delegatedAuthority?: number[];
  personalAssistant?: number[];
  specialAssistant?: number[];
  officeManager?: number[];
}

export interface IClusterByShortName {
  id: number;
  shortName: string;
}
