import { ERole } from '@modules/user-role/enums/role.enum';
import { User } from '@common/database/models/user.model';
import { Division } from '@common/database/models/division.model';
import { TDivisionResponse } from '@common/types/division.types';
import { RoleAssignment } from '@common/database/models/role-assignment.model';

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
    };
  }) as TDivisionResponse[];
};
