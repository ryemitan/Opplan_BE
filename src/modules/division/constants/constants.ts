import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { Department } from '@common/database/models/department.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { WorkProgram } from '@common/database/models/work-program.model';

export const DIVISION_RELATIONS = [
  {
    model: RoleAssignment,
    as: 'roleAssignments',
    required: false,
    where: { entityType: EUserAssignment.DIVISION },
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
    model: Department,
    as: 'departments',
    required: false,
    // AOP-4875: archived departments are hidden from division detail/list views.
    where: { isArchived: false },
  },
  {
    model: WorkProgram,
    as: 'workPrograms',
    required: false,
    attributes: ['id', 'name'],
    through: { attributes: [] },
  },
];
