import { UserRole } from '@common/database/models/user-role.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';

@Table({ tableName: 'role_assignment' })
export class RoleAssignment extends Model {
  @ForeignKey(() => UserRole)
  @Column({ allowNull: false })
  roleId: number;

  @Column({ allowNull: false })
  entityId: number;

  @Column({ allowNull: false })
  entityType: EUserAssignment;

  @BelongsTo(() => UserRole, { foreignKey: 'roleId' })
  userRole: UserRole;

  @BelongsTo(() => Division, { foreignKey: 'entityId', constraints: false })
  division: Division;

  @BelongsTo(() => Department, { foreignKey: 'entityId', constraints: false })
  department: Department;
}
