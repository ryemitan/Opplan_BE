import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { Department } from '@common/database/models/department.model';

export const DIVISION_RELATIONS = [
  {
    model: User,
    as: 'personalAssistant',
    required: false,
  },
  {
    model: Cluster,
    as: 'cluster',
    required: false,
  },
  {
    model: User,
    as: 'managingDirector',
    required: false,
  },
  {
    model: Department,
    as: 'departments',
    required: false,
  },
  {
    model: User,
    as: 'divisionOfficeManager',
    required: false,
  },
];
