import { ERole } from '@modules/user-role/enums/role.enum';
import { User } from '@common/database/models/user.model';
import { Department } from '@common/database/models/department.model';
import { TDepartmentResponse } from '@common/types/department.types';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { formatUserFullName } from '@modules/audit-log/helpers/user-audit-context.helper';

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
      };
    }

    roleAssignments.forEach((roleAssignment: RoleAssignment) => {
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
    };
  }) as TDepartmentResponse[];
};
