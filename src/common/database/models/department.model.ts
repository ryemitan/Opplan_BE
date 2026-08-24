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
import { EDepartmentType } from '@common/enums/department';
import { Division } from '@common/database/models/division.model';
import { Unit } from '@common/database/models/unit.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { Objective } from '@common/database/models/objective.model';
import { WorkProgram } from './work-program.model';
import { WorkProgramToDepartment } from './work-programs-to-departments.model';
import { CrrGlSubheadVersionRow } from './crr-gl-subhead-version-row.model';
import { User } from '@common/database/models/user.model';
import { IArchivedRoleSnapshot } from '@common/interfaces/department.interface';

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

  // AOP-6910 archive provenance (AC 12.d / 12.g). Both are written once, inside
  // the conversion transaction, and are NULL on rows archived before that
  // migration (no backfill). `archivedRoleSnapshot` is display-only — CASL and
  // the Users screen read live `role_assignment` rows, never this column.
  @ForeignKey(() => User)
  @Column({ allowNull: true })
  archivedById: number;

  @BelongsTo(() => User, 'archivedById')
  archivedBy: User;

  // Explicitly nullable: NULL both for rows archived before this migration (no
  // backfill) and for a department that had no assignments to freeze. Readers
  // must null-guard before mapping — the type makes that a compile error.
  @Column({ allowNull: true, type: DataType.JSONB })
  archivedRoleSnapshot: IArchivedRoleSnapshot[] | null;

  /**
   * AOP-7082 — the archived Division this department was **downgraded from**,
   * i.e. the row whose `convertedToDepartmentId` points here.
   *
   * This is the OPPOSITE direction to `convertedToDivision` above, and the two
   * are easy to confuse: `convertedToDivisionId` is written by `archiveDepartment`
   * when a **department** is promoted (department → division), so it is NULL on a
   * department created by a downgrade. The downgrade only ever writes
   * `division.convertedToDepartmentId`, which is why the predecessor must be
   * reached from this side. Anything asking "did this department come from a
   * division?" (AC 10.d past-year restriction, AC 13 delete guard) must use THIS
   * association, never a column on `Department`.
   */
  @HasOne(() => Division, 'convertedToDepartmentId')
  convertedFromDivision: Division;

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
