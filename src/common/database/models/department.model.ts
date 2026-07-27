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
import { EDepartmentType } from '@common/enums/department';
import { Division } from '@common/database/models/division.model';
import { Unit } from '@common/database/models/unit.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { Objective } from '@common/database/models/objective.model';
import { WorkProgram } from './work-program.model';
import { WorkProgramToDepartment } from './work-programs-to-departments.model';
import { CrrGlSubheadVersionRow } from './crr-gl-subhead-version-row.model';

@Table({ tableName: 'department' })
export class Department extends Model {
  @Column({ allowNull: false, defaultValue: EDepartmentType.DEPARTMENT })
  type: EDepartmentType;

  // Uniqueness is enforced by the partial unique index
  // `department_short_name_active` (live rows only) — see AOP-4875 P1 migration.
  @Column({ allowNull: false })
  shortName: string;

  @Column({ allowNull: true })
  fullName: string;

  @ForeignKey(() => Cluster)
  @Column({ allowNull: true })
  clusterId: number;

  @ForeignKey(() => Division)
  @Column({ allowNull: true })
  divisionId: number;

  @BelongsTo(() => Cluster)
  cluster: Cluster;

  // Pinned FK — `department` now has two FKs to `division` (divisionId +
  // convertedToDivisionId), so the parent-division association must be explicit.
  @BelongsTo(() => Division, 'divisionId')
  division: Division;

  // AOP-4875 archiving foundation: frozen once the department is converted to a
  // division. `convertedToDivisionId` links the archived row to its successor.
  @Column({ allowNull: false, defaultValue: false })
  isArchived: boolean;

  @Column({ allowNull: true })
  archivedAt: Date;

  @ForeignKey(() => Division)
  @Column({ allowNull: true })
  convertedToDivisionId: number;

  @BelongsTo(() => Division, 'convertedToDivisionId')
  convertedToDivision: Division;

  @Column({ allowNull: false, defaultValue: true })
  canHasAnOpPlan: boolean;

  @Column({ allowNull: false, defaultValue: false })
  hasAnOpPlan: boolean;

  @HasMany(() => RoleAssignment, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EUserAssignment.DEPARTMENT,
    },
  })
  roleAssignments: RoleAssignment[];

  @HasMany(() => RoleAssignment, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EUserAssignment.DEPARTMENT,
    },
  })
  roleAssignmentsSearch: RoleAssignment[];

  @HasMany(() => Unit)
  units: Unit[];

  @HasMany(() => CrrGlSubheadVersionRow)
  crrGlSubheadVersionRows: CrrGlSubheadVersionRow[];

  @BelongsToMany(() => Objective, () => ObjectiveToDepartment)
  objectives: Objective[];

  @BelongsToMany(() => WorkProgram, () => WorkProgramToDepartment)
  workPrograms: WorkProgram[];
}
