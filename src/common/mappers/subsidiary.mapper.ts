import { ERole } from '@modules/user-role/enums/role.enum';
import { User } from '@common/database/models/user.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { Subsidiary } from '@common/database/models/subsidiary.model';
import { TSubsidiaryResponse } from '@common/types/subsidiary.types';

export const subsidiaryMapper = (
  subsidiaries: Subsidiary[],
): TSubsidiaryResponse[] => {
  if (!subsidiaries.length) {
    return [];
  }

  return subsidiaries.map((subsidiary) => {
    const { roleAssignments, ...subsidiaryRest } = subsidiary.get({
      plain: true,
    });

    const personalAssistant: User[] = [];
    const officeManager: User[] = [];
    const subsidiaryCeo = {};

    if (!roleAssignments.length) {
      return {
        ...subsidiaryRest,
        personalAssistant,
        officeManager,
        subsidiaryCeo: null,
        assignmentsOnUserLevelCount: 0,
      };
    }

    roleAssignments.forEach((roleAssignment: RoleAssignment) => {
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
          case ERole.SUBSIDIARY_CEO:
            Object.assign(subsidiaryCeo, user);
            break;
          default:
            break;
        }
      }
    });

    return {
      ...subsidiaryRest,
      personalAssistant,
      officeManager,
      subsidiaryCeo: Object.keys(subsidiaryCeo).length ? subsidiaryCeo : null,
      assignmentsOnUserLevelCount: roleAssignments.length,
    };
  }) as TSubsidiaryResponse[];
};
