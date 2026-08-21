import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { userBaseWithoutJoins } from '@common/response-samples/user.response';
import { clusterWithoutJoins } from '@common/response-samples/cluster.response';
import {
  IDivisionBaseResponse,
  IDivisionWithoutJoins,
} from '@common/interfaces/division.interface';
import { HttpStatus } from '@nestjs/common';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { departmentBaseWithoutJoins } from '@common/response-samples/department.response';

export const createDivisionResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create division',
  schema: {
    example: { id: 1 },
  },
};

export const updateDivisionResponse: IBaseResponseSample = {
  status: 200,
  description: 'Update division',
};

export const divisionWithoutJoins: IDivisionWithoutJoins = {
  id: 1,
  shortName: 'test',
  fullName: 'test',
  clusterId: 1,
  managingDirectorId: 1,
  hasAnOpPlan: true,
  canHasAnOpPlan: true,
  isArchived: false,
  archivedAt: null,
  convertedToDepartmentId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const divisionWithDepartments = {
  ...divisionWithoutJoins,
  departments: [departmentBaseWithoutJoins],
};

export const divisionBase: IDivisionBaseResponse = {
  ...divisionWithoutJoins,
  cluster: clusterWithoutJoins,
  managingDirector: userBaseWithoutJoins,
  personalAssistant: [userBaseWithoutJoins],
  departments: [departmentBaseWithoutJoins],
  officeManager: [userBaseWithoutJoins],
  assignmentsOnUserLevelCount: 3,
  // AOP-6910 AC 13 — advisory; DivisionService.deleteById is authoritative.
  canDelete: false,
  deleteBlockReason: 'HAS_ASSIGNED_USERS',
};

export const getDivisionsListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: IDivisionBaseResponse[];
    };
  };
} = {
  status: 200,
  description: 'Get divisions list',
  schema: {
    example: {
      count: 1,
      rows: [divisionBase],
    },
  },
};

export const getDivisionResponse: IBaseResponseSample & {
  schema: {
    example: IDivisionBaseResponse;
  };
} = {
  status: 200,
  description: 'Get division',
  schema: {
    example: divisionBase,
  },
};

export const divisionNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'Division not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

export const deleteDivisionResponse: IBaseResponseSample = {
  status: 200,
  description: 'Delete division',
};
