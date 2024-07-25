import { IClusterBaseResponse } from '@common/interfaces/cluster.interface';
import { User } from '@common/database/models/user.model';
import { EDepartmentType } from '@common/enums/department';
import { IDivisionBaseResponse } from '@common/interfaces/division.interface';

export interface IDepartmentBaseResponse {
  id: number;
  type?: EDepartmentType;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  divisionId?: number;
  headOfDepartmentOrManagementUnitId?: number;
  headOfDepartmentOrManagementUnit: Partial<User>;
  hasAnOpPlan?: boolean;
  cluster: IClusterBaseResponse;
  division: IDivisionBaseResponse;
  personalAssistant?: Partial<User>[];
  officeManager?: Partial<User>[];
  createdAt: Date;
  updatedAt: Date;
}
