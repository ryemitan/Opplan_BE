import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { userBaseWithoutJoins } from '@common/response-samples/user.response';
import { clusterWithoutJoins } from '@common/response-samples/cluster.response';
import { HttpStatus } from '@nestjs/common';
import { EDepartmentType } from '@common/enums/department';
import { divisionWithoutJoins } from '@common/response-samples/division.response';
import {
  IDepartmentBaseResponse,
  IDepartmentBaseResponseWithoutJoins,
} from '@common/interfaces/department.interface';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';

export const createDepartmentResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create department',
  schema: {
    example: { id: 1 },
  },
};

export const updateDepartmentResponse: IBaseResponseSample = {
  status: 200,
  description: 'Update department',
};

export const departmentBaseWithoutJoins: IDepartmentBaseResponseWithoutJoins = {
  id: 1,
  type: EDepartmentType.DEPARTMENT,
  shortName: 'test',
  fullName: 'test',
  clusterId: 1,
  divisionId: 1,
  headOfDepartmentOrManagementUnitId: 1,
  hasAnOpPlan: true,
  canHasAnOpPlan: true,
  isArchived: false,
  archivedAt: null,
  convertedToDivisionId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

/**
 * The department shape returned by the department endpoints themselves, i.e.
 * everything `departmentMapper` produces. The AOP-6910 provenance/eligibility
 * fields live here rather than on `departmentBaseWithoutJoins` on purpose: that
 * sample is reused as the *nested* department example by the cluster, division,
 * objective and user responses, whose departments come from plain Sequelize
 * includes and never pass through the mapper or `withUpgradeEligibility`.
 */
export const departmentBase: IDepartmentBaseResponse = {
  ...departmentBaseWithoutJoins,
  personalAssistant: [userBaseWithoutJoins],
  headOfDepartmentOrManagementUnit: userBaseWithoutJoins,
  cluster: clusterWithoutJoins,
  division: divisionWithoutJoins,
  officeManager: [userBaseWithoutJoins],
  assignmentsOnUserLevelCount: 1,
  // Populated only on rows archived by an upgrade (AC 12.d / 12.g).
  archivedBy: null,
  archivedRoles: [],
  // List responses only — the detail route does not compute eligibility.
  canUpgrade: true,
  // AOP-7082 AC 13 — derived by the mapper, so present on both list and detail.
  // `deleteBlockReason` is omitted when `canDelete` is true.
  canDelete: false,
  deleteBlockReason: 'PREDECESSOR_HAS_OP_PLANS',
};

export const getDepartmentListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: IDepartmentBaseResponse[];
    };
  };
} = {
  status: 200,
  description: 'Get department list',
  schema: {
    example: {
      count: 1,
      rows: [departmentBase],
    },
  },
};

export const getDepartmentResponse: IBaseResponseSample & {
  schema: {
    example: IDepartmentBaseResponse;
  };
} = {
  status: 200,
  description: 'Get department',
  schema: {
    example: departmentBase,
  },
};

export const departmentNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'Department not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

export const deleteDepartmentResponse: IBaseResponseSample = {
  status: 200,
  description: 'Delete department',
};
