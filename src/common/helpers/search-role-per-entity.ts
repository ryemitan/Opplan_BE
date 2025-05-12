import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IncludeOptions, Op } from 'sequelize';

export const buildRoleAssignmentIncludeForSearch = (
  search: string,
  entityType: EUserAssignment,
  roles: ERole[],
): IncludeOptions => {
  if (!search) return null;

  return {
    model: RoleAssignment,
    as: 'roleAssignments',
    required: false,
    where: { entityType: entityType },
    include: [
      {
        model: UserRole,
        as: 'userRole',
        required: true,
        where: {
          role: {
            [Op.in]: roles,
          },
        },
        include: [
          {
            model: User,
            as: 'user',
            required: true,
            where: { isActive: true },
          },
        ],
      },
    ],
  };
};
