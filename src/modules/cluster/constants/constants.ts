import { User } from '@common/database/models/user.model';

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
];
