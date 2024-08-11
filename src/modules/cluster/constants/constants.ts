import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export const CLUSTER_RELATIONS = [
  {
    model: RoleAssignment,
    as: 'roleAssignments',
    required: false,
    where: { entityType: EUserAssignment.CLUSTER },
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
    model: Division,
    as: 'divisions',
    required: false,
  },
  {
    model: Department,
    as: 'departments',
    required: false,
  },
];
