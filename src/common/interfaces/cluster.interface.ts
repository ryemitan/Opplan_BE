import { IDivisionWithoutJoins } from '@common/interfaces/division.interface';
import { IUserWithoutJoinsResponse } from '@common/interfaces/user.interface';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';

export interface IClusterWithoutJoins {
  id: number;
  executiveId: number;
  shortName?: string;
  fullName?: string;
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
