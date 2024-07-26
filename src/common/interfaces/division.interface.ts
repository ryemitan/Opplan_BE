import { IClusterWithoutJoins } from '@common/interfaces/cluster.interface';
import { IDepartmentBaseResponseWithoutJoins } from '@common/interfaces/department.interface';
import { IUserWithoutJoinsResponse } from '@common/interfaces/user.interface';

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
}
