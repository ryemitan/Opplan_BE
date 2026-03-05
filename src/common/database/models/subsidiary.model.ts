import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  BelongsTo,
  BelongsToMany,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { Cluster } from '@common/database/models/cluster.model';
import { WorkProgram } from './work-program.model';
import { WorkProgramToSubsidiary } from './work-programs-to-subsidiaries.model';

@Table({ tableName: 'subsidiary' })
export class Subsidiary extends Model {
  @Column({ allowNull: false, unique: true })
  shortName: string;

  @Column({ allowNull: true })
  fullName: string;

  @ForeignKey(() => Cluster)
  @Column({ allowNull: true })
  clusterId: number;

  @Column({ allowNull: false, defaultValue: true })
  canHasAnOpPlan: boolean;

  @Column({ allowNull: false, defaultValue: false })
  hasAnOpPlan: boolean;

  @BelongsTo(() => Cluster)
  cluster: Cluster;

  @HasMany(() => RoleAssignment, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EUserAssignment.SUBSIDIARY,
    },
  })
  roleAssignments: RoleAssignment[];

  @BelongsToMany(() => WorkProgram, () => WorkProgramToSubsidiary)
  workPrograms: WorkProgram[];
}
