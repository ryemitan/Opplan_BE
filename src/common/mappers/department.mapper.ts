import { ERole } from '@modules/user-role/enums/role.enum';
import { User } from '@common/database/models/user.model';
import { Department } from '@common/database/models/department.model';
import { TDepartmentResponse } from '@common/types/department.types';

export const departmentMapper = (
  departments: Department[],
): TDepartmentResponse[] => {
  if (!departments.length) {
    return [];
  }

  return departments.map((department) => {
    const { roleAssignments, ...departmentRest } = department.get({
      plain: true,
    });

    const personalAssistant: User[] = [];
    const officeManager: User[] = [];
    const headOfDepartmentOrManagementUnit = {};

    if (!roleAssignments.length) {
      return {
        ...departmentRest,
        personalAssistant,
        officeManager,
        headOfDepartmentOrManagementUnit: null,
      };
    }

    roleAssignments.forEach((roleAssignment) => {
      const { user } = roleAssignment.userRole;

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
    });

    return {
      ...departmentRest,
      personalAssistant,
      officeManager,
      headOfDepartmentOrManagementUnit: Object.keys(
        headOfDepartmentOrManagementUnit,
      ).length
        ? headOfDepartmentOrManagementUnit
        : null,
    };
  }) as TDepartmentResponse[];
};
