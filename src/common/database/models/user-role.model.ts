import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'user_role' })
export class UserRole extends Model {
  @ForeignKey(() => User)
  @Column({ allowNull: false })
  userId: number;

  @Column({ allowNull: false })
  role: ERole;
}
