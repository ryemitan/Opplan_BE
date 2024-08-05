import { JobTitle } from '@common/database/models/job-title.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from './user.model';
import { Cluster } from './cluster.model';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { DepartmentPersonalAssistant } from '@common/database/models/department-personal-assistant.model';
import { DepartmentOfficeManager } from '@common/database/models/department-office-manager.model';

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
];
