import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IRecallStageConfig } from '@modules/operational-plan-review/interfaces/recall-permissions-interface';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';

export enum ERecallPermissionType {
  DEPARTMENT_ROLES = 'department_roles',
  DIVISION_ROLES = 'division_roles',
  SUBSIDIARY_ROLES = 'subsidiary_roles',
  GLOBAL_ROLES = 'global_roles',
}

export const RECALL_PERMISSIONS_CONFIG: Record<string, IRecallStageConfig> = {
  [EOperationPlanStatus.DEPARTMENT_REVIEW]: {
    [ERecallPermissionType.DEPARTMENT_ROLES]: {
      roles: [
        ERole.STANDARD_USER,
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ERole.DEPARTMENT_ADMINISTRATOR,
        ERole.PERSONAL_ASSISTANT,
        ERole.MANAGING_DIRECTOR,
        ERole.PLATFORM_ADMINISTRATOR,
      ],
      entityType: EUserAssignment.DEPARTMENT,
      entityIdField: 'departmentId',
    },
    [ERecallPermissionType.DIVISION_ROLES]: {
      roles: [ERole.MANAGING_DIRECTOR, ERole.PLATFORM_ADMINISTRATOR],
      entityType: EUserAssignment.DIVISION,
      entityIdField: 'divisionId',
    },
  },
  [EOperationPlanStatus.DIVISION_REVIEW]: {
    [ERecallPermissionType.DIVISION_ROLES]: {
      roles: [
        ERole.STANDARD_USER,
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ERole.DEPARTMENT_ADMINISTRATOR,
        ERole.PERSONAL_ASSISTANT,
        ERole.MANAGING_DIRECTOR,
        ERole.DIVISION_ADMINISTRATOR,
        ERole.PLATFORM_ADMINISTRATOR,
      ],
      entityType: EUserAssignment.DIVISION,
      entityIdField: 'divisionId',
    },
    [ERecallPermissionType.DEPARTMENT_ROLES]: {
      roles: [
        ERole.STANDARD_USER,
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ERole.DEPARTMENT_ADMINISTRATOR,
        ERole.PERSONAL_ASSISTANT,
        ERole.MANAGING_DIRECTOR,
        ERole.PLATFORM_ADMINISTRATOR,
      ],
      entityType: EUserAssignment.DEPARTMENT,
      entityIdField: 'departmentId',
    },
  },
  [EOperationPlanStatus.SUBSIDIARY_REVIEW]: {
    [ERecallPermissionType.SUBSIDIARY_ROLES]: {
      roles: [
        ERole.STANDARD_USER,
        ERole.PERSONAL_ASSISTANT,
        ERole.SUBSIDIARY_CEO,
        ERole.SUBSIDIARY_ADMINISTRATOR,
        ERole.PLATFORM_ADMINISTRATOR,
      ],
      entityType: EUserAssignment.SUBSIDIARY,
      entityIdField: 'subsidiaryId',
    },
  },
  [EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW]: {
    [ERecallPermissionType.DEPARTMENT_ROLES]: {
      roles: [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT],
      entityType: EUserAssignment.DEPARTMENT,
      entityIdField: 'departmentId',
    },
    [ERecallPermissionType.DIVISION_ROLES]: {
      roles: [ERole.MANAGING_DIRECTOR],
      entityType: EUserAssignment.DIVISION,
      entityIdField: 'divisionId',
    },
    [ERecallPermissionType.SUBSIDIARY_ROLES]: {
      roles: [ERole.SUBSIDIARY_CEO],
      entityType: EUserAssignment.SUBSIDIARY,
      entityIdField: 'subsidiaryId',
    },
  },
  [EOperationPlanStatus.EXECUTIVE_REVIEW]: {
    [ERecallPermissionType.GLOBAL_ROLES]: {
      roles: [
        ERole.EXECUTIVE,
        ERole.DELEGATED_AUTHORITY,
        ERole.PLATFORM_ADMINISTRATOR,
      ],
    },
  },
};
