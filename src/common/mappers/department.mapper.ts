import { ERole } from '@modules/user-role/enums/role.enum';
import { User } from '@common/database/models/user.model';
import { Department } from '@common/database/models/department.model';
import { TDepartmentResponse } from '@common/types/department.types';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { formatUserFullName } from '@modules/audit-log/helpers/user-audit-context.helper';
import {
  DEPARTMENT_DELETE_BLOCK_REASON,
  TDepartmentDeleteBlockReason,
} from '@modules/department/constants/constants';

/**
 * AOP-7082 AC 13 — render-time delete eligibility, mirroring the guard chain in
 * `DepartmentService.deleteById` **in the same order** so the flag and the 400
 * can never disagree about the reason.
 *
 * Advisory only: the server stays authoritative. Two list-vs-detail gaps make
 * that necessary rather than merely tidy:
 *   - `units` is joined by `EXTENDED_DEPARTMENT_RELATIONS` (the detail read) but
 *     **not** by `DEPARTMENT_RELATIONS` (the list read), so a department with
 *     units can report `canDelete: true` in a list row and then 400;
 *   - list callers passing `excludeRelations: true` get no joins at all.
 * The detail response — `findById`, which uses the extended set — is the exact
 * one. Same honesty caveat the division mapper carries for its narrowed
 * `roleAssignments`.
 */
const resolveDeleteEligibility = (
  department: Record<string, any>,
  roleAssignmentCount: number,
): {
  canDelete: boolean;
  deleteBlockReason?: TDepartmentDeleteBlockReason;
} => {
  if (department.isArchived) {
    return {
      canDelete: false,
      deleteBlockReason: DEPARTMENT_DELETE_BLOCK_REASON.ALREADY_ARCHIVED,
    };
  }
  if (roleAssignmentCount > 0) {
    return {
      canDelete: false,
      deleteBlockReason: DEPARTMENT_DELETE_BLOCK_REASON.HAS_ASSIGNED_USERS,
    };
  }
  if (department.units?.length) {
    return {
      canDelete: false,
      deleteBlockReason: DEPARTMENT_DELETE_BLOCK_REASON.HAS_ASSOCIATIONS,
    };
  }
  if (department.hasAnOpPlan) {
    return {
      canDelete: false,
      deleteBlockReason: DEPARTMENT_DELETE_BLOCK_REASON.HAS_OWN_OP_PLANS,
    };
  }
  if (department.convertedFromDivision?.hasAnOpPlan) {
    return {
      canDelete: false,
      deleteBlockReason:
        DEPARTMENT_DELETE_BLOCK_REASON.PREDECESSOR_HAS_OP_PLANS,
    };
  }
  return { canDelete: true };
};

export const departmentMapper = (
  departments: Department[],
): TDepartmentResponse[] => {
  if (!departments.length) {
    return [];
  }

  return departments.map((department) => {
    const {
      roleAssignments,
      // AOP-6910: the raw provenance columns are replaced on the wire by the
      // shaped `archivedBy` / `archivedRoles` below, so they are dropped here
      // rather than exposed in two forms.
      archivedById,
      archivedRoleSnapshot,
      archivedBy: archivedByUser,
      ...departmentRest
    } = department.get({
      plain: true,
    });

    // Only archived rows carry provenance; live rows report null / [] so the FE
    // does not have to branch on isArchived (AC 12.d / 12.g).
    const archivedBy = archivedByUser
      ? {
          id: archivedByUser.id,
          fullName: formatUserFullName(archivedByUser),
        }
      : null;
    const archivedRoles = archivedRoleSnapshot ?? [];

    const hasObjectives = !!departmentRest.objectives?.length;
    const personalAssistant: User[] = [];
    const officeManager: User[] = [];
    const headOfDepartmentOrManagementUnit = {};

    if (!roleAssignments.length) {
      return {
        ...departmentRest,
        personalAssistant,
        officeManager,
        headOfDepartmentOrManagementUnit: null,
        assignmentsOnUserLevelCount: 0,
        hasObjectives,
        archivedBy,
        archivedRoles,
        ...resolveDeleteEligibility(departmentRest, 0),
      };
    }

    roleAssignments.forEach((roleAssignment: RoleAssignment) => {
      // `DEPARTMENT_RELATIONS` joins `userRole` with `required: false`, so an
      // orphaned role_assignment row arrives with `userRole: null` and the
      // destructure below would throw. The division mapper has guarded this
      // since AOP-4875; carried across here (AOP-7082) because the new
      // `canDelete` flag is computed after this loop and was unreachable for
      // such a row.
      if (!roleAssignment.userRole) {
        return;
      }

      const { user } = roleAssignment.userRole;

      if (user) {
        switch (roleAssignment.userRole.role) {
          case ERole.PERSONAL_ASSISTANT:
            personalAssistant.push(user);
            break;
          case ERole.OFFICE_MANAGER:
            officeManager.push(user);
            break;
          case ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT:
            Object.assign(headOfDepartmentOrManagementUnit, user);
            break;
          default:
            break;
        }
      }
    });

    let assignmentsOnUserLevelCount =
      personalAssistant.length + officeManager.length;
    if (Object.keys(headOfDepartmentOrManagementUnit).length) {
      assignmentsOnUserLevelCount += 1;
    }

    return {
      ...departmentRest,
      personalAssistant,
      officeManager,
      headOfDepartmentOrManagementUnit: Object.keys(
        headOfDepartmentOrManagementUnit,
      ).length
        ? headOfDepartmentOrManagementUnit
        : null,
      assignmentsOnUserLevelCount,
      hasObjectives,
      archivedBy,
      archivedRoles,
      // `roleAssignments.length`, not `assignmentsOnUserLevelCount`: the latter
      // counts only the three rendered roles, while `deleteById` blocks on ANY
      // assignment for the entity — which is what the raw length reflects.
      ...resolveDeleteEligibility(departmentRest, roleAssignments.length),
    };
  }) as TDepartmentResponse[];
};
