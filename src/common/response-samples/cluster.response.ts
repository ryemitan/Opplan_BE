import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { userBaseResponse } from '@common/response-samples/user.response';
import { HttpStatus } from '@nestjs/common';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { IClusterBaseResponse } from '@common/interfaces/cluster.interface';

export const createClusterResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create cluster',
};

export const updateClusterResponse: IBaseResponseSample = {
  status: 200,
  description: 'Update cluster',
};

export const clusterBase = {
  id: 1,
  shortName: 'test',
  fullName: 'test',
  executiveId: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
  personalAssistant: [userBaseResponse],
  delegatedAuthority: [userBaseResponse],
  officeManager: [userBaseResponse],
  specialAssistant: [userBaseResponse],
  executive: userBaseResponse,
};

export const getClustersListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: IClusterBaseResponse[];
    };
  };
} = {
  status: 200,
  description: 'Get clusters list',
  schema: {
    example: {
      count: 2,
      rows: [clusterBase],
    },
  },
};

export const getClusterResponse: IBaseResponseSample & {
  schema: {
    example: IClusterBaseResponse;
  };
} = {
  status: 200,
  description: 'Get cluster',
  schema: {
    example: clusterBase,
  },
};

export const clusterNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'Cluster not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

export const deleteClusterResponse: IBaseResponseSample = {
  status: 200,
  description: 'Delete cluster',
};
