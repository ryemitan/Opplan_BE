import { JobTitle } from '@common/database/models/job-title.model';
import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from './user.model';
import { Cluster } from './cluster.model';
import { ClusterPersonalAssistant } from './cluster-personal-assistant.model';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';
import { Division } from '@common/database/models/division.model';
import { DivisionPersonalAssistant } from '@common/database/models/division-personal-assistant.model';
import { Department } from '@common/database/models/department.model';
import { DepartmentPersonalAssistant } from '@common/database/models/department-personal-assistant.model';
import { ClusterOfficeManager } from '@common/database/models/cluster-office-manager.model';
import { DepartmentOfficeManager } from '@common/database/models/department-office-manager.model';
import { DivisionOfficeManager } from '@common/database/models/division-office-manager.model';
import { Activity } from '@common/database/models/activity.model';
import { ActivityToDepartment } from '@common/database/models/activities-to-departments.model';
import { ActivityToDivision } from '@common/database/models/activities-to-divisions.model';

export const databaseModels = [
  User,
  ClusterPersonalAssistant,
  Cluster,
  ClusterSpecialAssistant,
  ClusterDelegatedAuthority,
  Division,
  DivisionPersonalAssistant,
  JobTitle,
  Department,
  DepartmentPersonalAssistant,
  ClusterOfficeManager,
  DepartmentOfficeManager,
  DivisionOfficeManager,
  UserRole,
  Activity,
  ActivityToDepartment,
  ActivityToDivision,
  OperationalPlanReview,
];
