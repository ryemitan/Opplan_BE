import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IncludeOptions, Op } from 'sequelize';

export const buildRoleAssignmentIncludeForSearch = (
  search: string,
  entityType: EUserAssignment,
): IncludeOptions => {
  return {
    model: RoleAssignment,
    as: 'roleAssignments',
    required: false,
    where: { entityType },
    include: [
      {
        model: UserRole,
        as: 'userRole',
        required: true,
        include: [
          {
            model: User,
            as: 'user',
            required: true,
            where: {
              isActive: true,
              [Op.or]: [
                { firstName: { [Op.iLike]: `%${search}%` } },
                { lastName: { [Op.iLike]: `%${search}%` } },
              ],
            },
          },
        ],
      },
    ],
  };
};
