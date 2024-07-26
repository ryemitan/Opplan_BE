import { User } from '@common/database/models/user.model';

export interface IClusterBaseResponse {
  id: number;
  shortName?: string;
  fullName?: string;
  createdAt: Date;
  updatedAt: Date;
  personalAssistant?: Partial<User>[];
  specialAssistant?: Partial<User>[];
  delegatedAuthority?: Partial<User>[];
  officeManager?: Partial<User>[];
  executive?: Partial<User>;
}
