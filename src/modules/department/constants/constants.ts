import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { Division } from '@common/database/models/division.model';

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
    model: User,
    as: 'headOfDepartmentOrManagementUnit',
    required: false,
  },
  {
    model: User,
    as: 'personalAssistant',
    required: false,
  },
  {
    model: User,
    as: 'departmentOfficeManager',
    required: false,
  },
];
