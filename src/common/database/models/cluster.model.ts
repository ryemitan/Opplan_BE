import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { Column, HasMany, Model, Table } from 'sequelize-typescript';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

@Table({ tableName: 'cluster' })
export class Cluster extends Model {
  @Column({ allowNull: false, unique: true })
  shortName: string;

  @Column({ allowNull: true })
  fullName: string;

  @HasMany(() => Department)
  departments: Department[];

  @HasMany(() => Division)
  divisions: Division[];

  @HasMany(() => RoleAssignment, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EUserAssignment.CLUSTER,
    },
  })
  roleAssignments: RoleAssignment[];
}
