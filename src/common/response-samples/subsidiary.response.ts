import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { clusterWithoutJoins } from '@common/response-samples/cluster.response';
import { HttpStatus } from '@nestjs/common';
import { SUBSIDIARY_ERROR_VOCABULARY } from '@common/error-vocabularies/subsidiary.error.vocabulary';
import {
  ISubsidiaryBaseResponse,
  ISubsidiaryWithoutJoins,
} from '@common/interfaces/subsidiary.interface';
import { userBaseWithoutJoins } from './user.response';

export const createSubsidiaryResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create subsidiary',
  schema: {
    example: { id: 1 },
  },
};

export const updateSubsidiaryResponse: IBaseResponseSample = {
  status: 200,
  description: 'Update subsidiary',
};

export const subsidiaryWithoutJoins: ISubsidiaryWithoutJoins = {
  id: 1,
  shortName: 'test',
  fullName: 'test',
  clusterId: 1,
  hasAnOpPlan: true,
  canHasAnOpPlan: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const subsidiaryBase: ISubsidiaryBaseResponse = {
  ...subsidiaryWithoutJoins,
  cluster: clusterWithoutJoins,
  subsidiaryCeo: userBaseWithoutJoins,
  personalAssistant: [userBaseWithoutJoins],
  officeManager: [userBaseWithoutJoins],
  assignmentsOnUserLevelCount: 3,
};

export const getSubsidiariesListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: ISubsidiaryBaseResponse[];
    };
  };
} = {
  status: 200,
  description: 'Get subsidiaries list',
  schema: {
    example: {
      count: 1,
      rows: [subsidiaryBase],
    },
  },
};

export const getSubsidiaryResponse: IBaseResponseSample & {
  schema: {
    example: ISubsidiaryBaseResponse;
  };
} = {
  status: 200,
  description: 'Get subsidiary',
  schema: {
    example: subsidiaryBase,
  },
};

export const subsidiaryNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'Subsidiary not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: SUBSIDIARY_ERROR_VOCABULARY.SUBSIDIARY_NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

export const deleteSubsidiaryResponse: IBaseResponseSample = {
  status: 200,
  description: 'Delete subsidiary',
};
