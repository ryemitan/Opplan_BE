import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { RoleAssignment } from '@common/database/models/role-assignment.model';

@Table({ tableName: 'user_role' })
export class UserRole extends Model {
  @ForeignKey(() => User)
  @Column({ allowNull: false })
  userId: number;

  @Column({ allowNull: false })
  role: ERole;

  @HasMany(() => RoleAssignment, { foreignKey: 'roleId', onDelete: 'CASCADE' })
  roleAssignments: RoleAssignment[];

  @BelongsTo(() => User, { foreignKey: 'userId' })
  user: User;

  @BelongsTo(() => User, { foreignKey: 'userId', constraints: false })
  userSearch: User;
}
