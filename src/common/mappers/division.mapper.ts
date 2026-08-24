import { ERole } from '@modules/user-role/enums/role.enum';
import { formatUserFullName } from '@modules/audit-log/helpers/user-audit-context.helper';
import { User } from '@common/database/models/user.model';
import { Division } from '@common/database/models/division.model';
import { TDivisionResponse } from '@common/types/division.types';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import {
  DIVISION_DELETE_BLOCK_REASON,
  TDivisionDeleteBlockReason,
} from '@modules/division/constants/constants';

/**
 * AOP-6910 AC 13 — render-time delete eligibility, mirroring the guard chain in
 * `DivisionService.deleteById` **in the same order** so the flag and the 400 can
 * never disagree about the reason.
 *
 * Advisory only: the server stays authoritative. In list responses the joined
 * `roleAssignments` set is narrowed to MD/PA/OM by a second include, so a
 * division whose only assignment is some other role can still report
 * `canDelete: true` and then 400 — the detail response, which joins the
 * unfiltered DIVISION-scoped set, is exact.
 */
const resolveDeleteEligibility = (
  division: Record<string, any>,
  roleAssignmentCount: number,
): { canDelete: boolean; deleteBlockReason?: TDivisionDeleteBlockReason } => {
  if (division.isArchived) {
    return {
      canDelete: false,
      deleteBlockReason: DIVISION_DELETE_BLOCK_REASON.ALREADY_ARCHIVED,
    };
  }
  if (roleAssignmentCount > 0) {
    return {
      canDelete: false,
      deleteBlockReason: DIVISION_DELETE_BLOCK_REASON.HAS_ASSIGNED_USERS,
    };
  }
  // `allDepartments` (unfiltered) not `departments` (live-only): the
  // department.divisionId FK is ON DELETE CASCADE, so an archived child would be
  // deleted with the division — `deleteById` blocks on it, and so must the flag.
  if (
    division.allDepartments?.length ||
    division.departments?.length ||
    division.units?.length
  ) {
    return {
      canDelete: false,
      deleteBlockReason: DIVISION_DELETE_BLOCK_REASON.HAS_ASSOCIATIONS,
    };
  }
  if (division.hasAnOpPlan) {
    return {
      canDelete: false,
      deleteBlockReason: DIVISION_DELETE_BLOCK_REASON.HAS_OWN_OP_PLANS,
    };
  }
  if (division.convertedFromDepartment?.hasAnOpPlan) {
    return {
      canDelete: false,
      deleteBlockReason: DIVISION_DELETE_BLOCK_REASON.PREDECESSOR_HAS_OP_PLANS,
    };
  }
  return { canDelete: true };
};

export const divisionMapper = (divisions: Division[]): TDivisionResponse[] => {
  if (!divisions.length) {
    return [];
  }

  return divisions.map((division) => {
    const {
      roleAssignments,
      // AOP-7082: the raw provenance columns are replaced on the wire by the
      // shaped `archivedBy` / `archivedRoles` below, so they are dropped here
      // rather than exposed in two forms — same reason as `departmentMapper`.
      // Dropping them in this one destructure covers both return branches, since
      // each spreads `divisionRest`.
      archivedById,
      archivedRoleSnapshot,
      archivedBy: archivedByUser,
      ...divisionRest
    } = division.get({ plain: true });

    // Only archived rows carry provenance; live rows report null / [] so the FE
    // does not have to branch on isArchived (AC 12.d / 12.g).
    const archivedBy = archivedByUser
      ? {
          id: archivedByUser.id,
          fullName: formatUserFullName(archivedByUser),
        }
      : null;
    const archivedRoles = archivedRoleSnapshot ?? [];

    const personalAssistant: User[] = [];
    const officeManager: User[] = [];
    const managingDirector = {};

    if (!roleAssignments.length) {
      return {
        ...divisionRest,
        personalAssistant,
        officeManager,
        managingDirector: null,
        assignmentsOnUserLevelCount: 0,
        archivedBy,
        archivedRoles,
        ...resolveDeleteEligibility(divisionRest, 0),
      };
    }

    roleAssignments.forEach((roleAssignment: RoleAssignment) => {
      if (!roleAssignment.userRole) {
        return;
      }

      const { user, role } = roleAssignment.userRole;

      if (user) {
        switch (roleAssignment.userRole.role) {
          case ERole.PERSONAL_ASSISTANT:
            personalAssistant.push(user);
            break;
          case ERole.OFFICE_MANAGER:
            officeManager.push(user);
            break;
          case ERole.MANAGING_DIRECTOR:
            Object.assign(managingDirector, user);
            break;
          default:
            break;
        }
      }
    });

    return {
      ...divisionRest,
      personalAssistant,
      officeManager,
      managingDirector: Object.keys(managingDirector).length
        ? managingDirector
        : null,
      assignmentsOnUserLevelCount: roleAssignments.length,
      archivedBy,
      archivedRoles,
      ...resolveDeleteEligibility(divisionRest, roleAssignments.length),
    };
  }) as TDivisionResponse[];
};
