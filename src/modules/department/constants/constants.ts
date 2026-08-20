import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { Division } from '@common/database/models/division.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { Unit } from '@common/database/models/unit.model';
import { Objective } from '@common/database/models/objective.model';
import { WorkProgram } from '@common/database/models/work-program.model';

/**
 * AOP-6910 AC 3.a — why a department cannot be upgraded. Stable **keys**, not
 * prose: the tooltip wording is FE-owned (AOP-6911, design `002` §Out of Scope),
 * so the API ships a discriminator the FE maps to copy and i18n.
 */
export const DEPARTMENT_UPGRADE_BLOCK_REASON = {
  /** Already converted — an archived department cannot be upgraded again. */
  ALREADY_ARCHIVED: 'ALREADY_ARCHIVED',
  /** ≥1 OP plan (any year) is not yet Cleared / Executive Review / Approved. */
  UNAPPROVED_OP_PLANS: 'UNAPPROVED_OP_PLANS',
} as const;

export type TDepartmentUpgradeBlockReason =
  (typeof DEPARTMENT_UPGRADE_BLOCK_REASON)[keyof typeof DEPARTMENT_UPGRADE_BLOCK_REASON];

export const DEPARTMENT_RELATIONS = [
  {
    model: Cluster,
    as: 'cluster',
    required: false,
  },
  // AOP-6910 AC 12.d — who archived the department. `required: false` so live
  // rows (archivedById NULL) are not filtered out; only id/names are selected
  // because the list renders `archivedBy: { id, fullName }`.
  {
    model: User,
    as: 'archivedBy',
    required: false,
    attributes: ['id', 'firstName', 'lastName'] satisfies (keyof User)[],
  },
  {
    model: Division,
    as: 'division',
    required: false,
  },
  {
    model: RoleAssignment,
    as: 'roleAssignments',
    required: false,
    where: { entityType: EUserAssignment.DEPARTMENT },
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
    model: Objective,
    as: 'objectives',
    required: false,
  },
  {
    model: WorkProgram,
    as: 'workPrograms',
    required: false,
    attributes: ['id', 'name'],
    through: { attributes: [] },
  },
];

export const EXTENDED_DEPARTMENT_RELATIONS = [
  ...DEPARTMENT_RELATIONS,
  {
    model: Unit,
    as: 'units',
    required: false,
  },
];
