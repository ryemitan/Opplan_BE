import { IClusterBaseResponse } from '@common/interfaces/cluster.interface';
import { User } from '@common/database/models/user.model';
import { IDepartmentBaseResponse } from '@common/interfaces/department.interface';

export interface IDivisionBaseResponse {
  id: number;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  managingDirectorId?: number;
  hasAnOpPlan?: boolean;
  cluster: IClusterBaseResponse;
  departments: IDepartmentBaseResponse[];
  managingDirector: Partial<User>;
  personalAssistant?: Partial<User>[];
  officeManager?: Partial<User>[];
  createdAt: Date;
  updatedAt: Date;
}
