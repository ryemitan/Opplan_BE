import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { Subsidiary } from '@common/database/models/subsidiary.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

@Table({ tableName: 'cluster' })
export class Cluster extends Model {
  @Column({ allowNull: false, unique: true })
  shortName: string;

  @Column({ allowNull: true })
  fullName: string;

  @ForeignKey(() => Cluster)
  @Column({ allowNull: true })
  reportingToClusterId: number | null;

  @BelongsTo(() => Cluster, 'reportingToClusterId')
  reportingTo: Cluster;

  @HasMany(() => Cluster, 'reportingToClusterId')
  childClusters: Cluster[];

  @HasMany(() => Department)
  departments: Department[];

  @HasMany(() => Division)
  divisions: Division[];

  @HasMany(() => Subsidiary)
  subsidiaries: Subsidiary[];

  @HasMany(() => RoleAssignment, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EUserAssignment.CLUSTER,
    },
  })
  roleAssignments: RoleAssignment[];
}
