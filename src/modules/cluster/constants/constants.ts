import { User } from '@common/database/models/user.model';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';

export const CLUSTER_RELATIONS = [
  {
    model: User,
    as: 'personalAssistant',
    required: false,
  },
  {
    model: User,
    as: 'executive',
    required: false,
  },
  {
    model: User,
    as: 'specialAssistant',
    required: false,
  },
  {
    model: User,
    as: 'delegatedAuthority',
    required: false,
  },
  {
    model: User,
    as: 'clusterOfficeManager',
    required: false,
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
