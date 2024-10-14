import { ERole } from '@modules/user-role/enums/role.enum';

export interface IAddRoleToUser {
  userId: number;
  role: ERole;
}
