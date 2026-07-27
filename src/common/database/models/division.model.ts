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
  // Uniqueness is enforced by the partial unique index
  // `division_short_name_active` (live rows only) — see AOP-4875 P1 migration.
  @Column({ allowNull: false })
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

  // AOP-4875 archiving foundation: frozen once the division is converted to a
  // department. `convertedToDepartmentId` links the archived row to its successor.
  @Column({ allowNull: false, defaultValue: false })
  isArchived: boolean;

  @Column({ allowNull: true })
  archivedAt: Date;

  @ForeignKey(() => Department)
  @Column({ allowNull: true })
  convertedToDepartmentId: number;

  @BelongsTo(() => Department, 'convertedToDepartmentId')
  convertedToDepartment: Department;

  @BelongsTo(() => Cluster)
  cluster: Cluster;

  // Pinned FK — `department` has two FKs to `division` (divisionId +
  // convertedToDivisionId); this reporting-children association uses divisionId.
  @HasMany(() => Department, 'divisionId')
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
