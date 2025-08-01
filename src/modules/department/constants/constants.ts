import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { Division } from '@common/database/models/division.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { UserRole } from '@common/database/models/user-role.model';
import { Unit } from '@common/database/models/unit.model';
import { Objective } from '@common/database/models/objective.model';
import { WorkProgram } from '@common/database/models/work-program.model';

export const DEPARTMENT_RELATIONS = [
  {
    model: Cluster,
    as: 'cluster',
    required: false,
  },
  {
    model: Division,
    as: 'division',
    required: false,
  },
  {
    model: RoleAssignment,
    as: 'roleAssignments',
    required: false,
    where: { entityType: EUserAssignment.DEPARTMENT },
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
    model: Objective,
    as: 'objectives',
    required: false,
  },
];

export const EXTENDED_DEPARTMENT_RELATIONS = [
  ...DEPARTMENT_RELATIONS,
  {
    model: Unit,
    as: 'units',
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
