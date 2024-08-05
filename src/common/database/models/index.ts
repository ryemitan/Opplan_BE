import { JobTitle } from '@common/database/models/job-title.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from './user.model';
import { Cluster } from './cluster.model';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { DepartmentPersonalAssistant } from '@common/database/models/department-personal-assistant.model';
import { DepartmentOfficeManager } from '@common/database/models/department-office-manager.model';
import { Activity } from '@common/database/models/activity.model';
import { ActivityToDepartment } from '@common/database/models/activities-to-departments.model';
import { ActivityToDivision } from '@common/database/models/activities-to-divisions.model';

export const databaseModels = [
  User,
  Cluster,
  Division,
  JobTitle,
  Department,
  DepartmentPersonalAssistant,
  DepartmentOfficeManager,
  UserRole,
  RoleAssignment,
  Activity,
  ActivityToDepartment,
  ActivityToDivision,
  OperationalPlanReview,
];
