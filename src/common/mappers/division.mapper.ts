import { ERole } from '@modules/user-role/enums/role.enum';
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
    const { roleAssignments, ...divisionRest } = division.get({ plain: true });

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
      ...resolveDeleteEligibility(divisionRest, roleAssignments.length),
    };
  }) as TDivisionResponse[];
};
