import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  BelongsTo,
  BelongsToMany,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  HasOne,
  Model,
  Table,
} from 'sequelize-typescript';
import { Cluster } from '@common/database/models/cluster.model';
import { User } from '@common/database/models/user.model';
import { IArchivedRoleSnapshot } from '@common/interfaces/department.interface';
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

  // AOP-7082 archive provenance (AC 12.d / 12.g), mirroring the department
  // columns. Both are written once, inside the conversion transaction, and are
  // NULL on rows archived before that migration (no backfill).
  // `archivedRoleSnapshot` is display-only — CASL and the Users screen read live
  // `role_assignment` rows, never this column.
  @ForeignKey(() => User)
  @Column({ allowNull: true })
  archivedById: number;

  @BelongsTo(() => User, 'archivedById')
  archivedBy: User;

  // Explicitly nullable: NULL both for rows archived before this migration (no
  // backfill) and for a division that had no assignments to freeze. Readers must
  // null-guard before mapping — the type makes that a compile error.
  @Column({ allowNull: true, type: DataType.JSONB })
  archivedRoleSnapshot: IArchivedRoleSnapshot[] | null;

  /**
   * AOP-6910 — the archived Department this division was **upgraded from**, i.e.
   * the row whose `convertedToDivisionId` points here.
   *
   * This is the OPPOSITE direction to `convertedToDepartment` above, and the two
   * are easy to confuse: `convertedToDepartmentId` is written by `archiveDivision`
   * when a **division** is demoted (division → department), so it is NULL on a
   * division created by an upgrade. The upgrade only ever writes
   * `department.convertedToDivisionId`, which is why the predecessor must be
   * reached from this side. Anything asking "did this division come from a
   * department?" (AC 10.a.vi past-year restriction, AC 13 delete guard) must use
   * THIS association, not `convertedToDepartment`.
   */
  @HasOne(() => Department, 'convertedToDivisionId')
  convertedFromDepartment: Department;

  @BelongsTo(() => Cluster)
  cluster: Cluster;

  // Pinned FK — `department` has two FKs to `division` (divisionId +
  // convertedToDivisionId); this reporting-children association uses divisionId.
  @HasMany(() => Department, 'divisionId')
  departments: Department[];

  /**
   * AOP-6910 — every reporting child, **archived ones included**. `departments`
   * above is filtered to live rows by `DIVISION_RELATIONS`, but
   * `department.divisionId` is ON DELETE **CASCADE**, so deleting a division
   * would delete its archived children too. The delete-eligibility flag counts
   * this unfiltered set so it agrees with `DivisionService.deleteById`.
   */
  @HasMany(() => Department, 'divisionId')
  allDepartments: Department[];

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
