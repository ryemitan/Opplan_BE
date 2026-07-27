import { Cluster } from '@common/database/models/cluster.model';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { Subsidiary } from '@common/database/models/subsidiary.model';

export const CLUSTER_REPORTING_TO_INCLUDE = {
  model: Cluster,
  as: 'reportingTo',
  required: false,
  attributes: ['id', 'shortName', 'fullName'],
};

export const CLUSTER_RELATIONS = [
  CLUSTER_REPORTING_TO_INCLUDE,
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
    // AOP-4875: archived divisions are hidden from the cluster org tree.
    where: { isArchived: false },
  },
  {
    model: Department,
    as: 'departments',
    required: false,
    // AOP-4875: archived departments are hidden from the cluster org tree.
    where: { isArchived: false },
  },
];

export const CLUSTER_DELETE_RELATIONS = [
  ...CLUSTER_RELATIONS,
  {
    model: Cluster,
    as: 'childClusters',
    required: false,
    attributes: ['id'],
  },
  {
    model: Subsidiary,
    as: 'subsidiaries',
    required: false,
    attributes: ['id'],
  },
];
