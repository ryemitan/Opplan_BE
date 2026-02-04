import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { WorkProgram } from '@common/database/models/work-program.model';

export const SUBSIDIARY_RELATIONS = [
  {
    model: RoleAssignment,
    as: 'roleAssignments',
    required: false,
    where: { entityType: EUserAssignment.SUBSIDIARY },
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
    model: Cluster,
    as: 'cluster',
    required: false,
  },
  {
    model: WorkProgram,
    as: 'workPrograms',
    required: false,
    attributes: ['id', 'name'],
    through: { attributes: [] },
  },
];
