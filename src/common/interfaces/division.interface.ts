import { IClusterBaseResponse } from '@common/interfaces/cluster.interface';
import { User } from '@common/database/models/user.model';

export interface IDivisionBaseResponse {
  id: number;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  managingDirectorId?: number;
  hasAnOpPlan?: boolean;
  cluster: IClusterBaseResponse;
  managingDirector: Partial<User>;
  personalAssistant?: Partial<User>[];
  createdAt: Date;
  updatedAt: Date;
}
