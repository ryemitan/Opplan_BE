import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { Department } from '@common/database/models/department.model';
import { Unit } from '@common/database/models/unit.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { WorkProgram } from '@common/database/models/work-program.model';

/**
 * AOP-6910 AC 13 — why a division cannot be deleted. Stable **keys**, not prose:
 * tooltip wording is FE-owned (AOP-6911), so the API ships a discriminator.
 * Mirrors `DEPARTMENT_UPGRADE_BLOCK_REASON`.
 */
/**
 * AOP-7082 AC 3 — why a division cannot be downgraded. Stable **keys**, not
 * prose: the tooltip wording is FE-owned (AOP-7085), so the API ships a
 * discriminator the FE maps to copy and i18n. Mirrors
 * `DEPARTMENT_UPGRADE_BLOCK_REASON`.
 *
 * Order matters — see `DivisionService.withDowngradeEligibility`, which reports
 * them in the same precedence as the service guard chain.
 */
export const DIVISION_DOWNGRADE_BLOCK_REASON = {
  /** Already converted — an archived division cannot be downgraded again. */
  ALREADY_ARCHIVED: 'ALREADY_ARCHIVED',
  /** Has live reporting departments that must be re-homed first. */
  HAS_CHILD_DEPARTMENTS: 'HAS_CHILD_DEPARTMENTS',
  /** >=1 OP plan (any year, past included) is not yet Cleared / Exec Review / Approved. */
  UNAPPROVED_OP_PLANS: 'UNAPPROVED_OP_PLANS',
} as const;

export type TDivisionDowngradeBlockReason =
  (typeof DIVISION_DOWNGRADE_BLOCK_REASON)[keyof typeof DIVISION_DOWNGRADE_BLOCK_REASON];

export const DIVISION_DELETE_BLOCK_REASON = {
  /** Has reporting departments and/or units. */
  HAS_ASSOCIATIONS: 'HAS_ASSOCIATIONS',
  /** Owns OP plans of its own. */
  HAS_OWN_OP_PLANS: 'HAS_OWN_OP_PLANS',
  /** Created by upgrading a Department that owns historical OP plans (AC 13). */
  PREDECESSOR_HAS_OP_PLANS: 'PREDECESSOR_HAS_OP_PLANS',
  /** Has users assigned to it (Managing Director, PA, OM, ...). */
  HAS_ASSIGNED_USERS: 'HAS_ASSIGNED_USERS',
  /** Already archived by a demotion — nothing to delete. */
  ALREADY_ARCHIVED: 'ALREADY_ARCHIVED',
} as const;

export type TDivisionDeleteBlockReason =
  (typeof DIVISION_DELETE_BLOCK_REASON)[keyof typeof DIVISION_DELETE_BLOCK_REASON];

export const DIVISION_RELATIONS = [
  // AOP-7082 AC 12.d — who archived the division. `required: false` so live rows
  // (archivedById NULL) are not filtered out; only id/names are selected because
  // the list renders `archivedBy: { id, fullName }`.
  {
    model: User,
    as: 'archivedBy',
    required: false,
    attributes: ['id', 'firstName', 'lastName'] satisfies (keyof User)[],
  },
  {
    model: RoleAssignment,
    as: 'roleAssignments',
    required: false,
    where: { entityType: EUserAssignment.DIVISION },
    include: [
      {
        model: UserRole,
        as: 'userRole',
        required: false,
        include: [
          {
            model: User,
            as: 'user',
            required: false,
            where: { isActive: true },
          },
        ],
      },
    ],
  },
  {
    model: Cluster,
    as: 'cluster',
    required: false,
  },
  {
    model: Department,
    as: 'departments',
    required: false,
    // AOP-4875: archived departments are hidden from division detail/list views.
    where: { isArchived: false },
  },
  // AOP-6910 AC 13 — inputs for the `canDelete` / `deleteBlockReason` hint the
  // mapper derives. `units` and `allDepartments` mirror the delete guard's
  // association check (archived children included — that FK cascades);
  // `convertedFromDepartment` is the archived predecessor whose historical OP
  // plans block deletion. All read-only and minimally projected.
  {
    model: Unit,
    as: 'units',
    required: false,
    attributes: ['id'] satisfies (keyof Unit)[],
  },
  {
    model: Department,
    as: 'convertedFromDepartment',
    required: false,
    attributes: ['id', 'hasAnOpPlan'] satisfies (keyof Department)[],
  },
  {
    model: Department,
    as: 'allDepartments',
    required: false,
    attributes: ['id'] satisfies (keyof Department)[],
  },
  {
    model: WorkProgram,
    as: 'workPrograms',
    required: false,
    attributes: ['id', 'name'],
    through: { attributes: [] },
  },
];
