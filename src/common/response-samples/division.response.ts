import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { userBaseResponse } from '@common/response-samples/user.response';
import { clusterBase } from '@common/response-samples/cluster.response';
import { IDivisionBaseResponse } from '@common/interfaces/division.interface';
import { HttpStatus } from '@nestjs/common';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { departmentBase } from '@common/response-samples/department.response';

export const createDivisionResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create division',
};

export const updateDivisionResponse: IBaseResponseSample = {
  status: 200,
  description: 'Update division',
};

export const divisionBase = {
  id: 1,
  shortName: 'test',
  fullName: 'test',
  clusterId: 1,
  managingDirectorId: 1,
  hasAnOpPlan: true,
  cluster: clusterBase,
  managingDirector: userBaseResponse,
  personalAssistant: [userBaseResponse],
  departments: [departmentBase],
  officeManager: [userBaseResponse],
  createdAt: new Date(),
  updatedAt: new Date(),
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
