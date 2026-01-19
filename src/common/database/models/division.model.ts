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
import { Department } from '@common/database/models/department.model';
import { Unit } from '@common/database/models/unit.model';
import { Objective } from '@common/database/models/objective.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import { WorkProgram } from './work-program.model';
import { WorkProgramToDivision } from './work-programs-to-divisions.model';
import { CrrGlSubheadVersionRow } from './crr-gl-subhead-version-row.model';

@Table({ tableName: 'division' })
export class Division extends Model {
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

  @HasMany(() => Department)
  departments: Department[];

  @HasMany(() => RoleAssignment, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EUserAssignment.DIVISION,
    },
  })
  roleAssignments: RoleAssignment[];

  @HasMany(() => Unit)
  units: Unit[];

  @HasMany(() => CrrGlSubheadVersionRow)
  crrGlSubheadVersionRows: CrrGlSubheadVersionRow[];

  @BelongsToMany(() => Objective, () => ObjectiveToDivision)
  objectives: Objective[];

  @BelongsToMany(() => WorkProgram, () => WorkProgramToDivision)
  workPrograms: WorkProgram[];
}
