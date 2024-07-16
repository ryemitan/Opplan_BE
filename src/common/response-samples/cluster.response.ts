import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { User } from '@common/database/models/user.model';
import { userBaseResponse } from '@common/response-samples/user.response';
import { Cluster } from '@common/database/models/cluster.model';
import { HttpStatus } from '@nestjs/common';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';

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
  createdAt: new Date(),
  updatedAt: new Date(),
  personalAssistant: [userBaseResponse],
  delegatedAuthority: [userBaseResponse],
  specialAssistant: [userBaseResponse],
  executive: userBaseResponse,
};

export const getClustersListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: {
        id: number;
        shortName?: string;
        fullName?: string;
        createdAt: Date;
        updatedAt: Date;
        personalAssistant?: Partial<User>[];
        specialAssistant?: Partial<User>[];
        delegatedAuthority?: Partial<User>[];
        executive?: Partial<User>;
      }[];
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
    example: Partial<Cluster>;
  };
} = {
  status: 200,
  description: 'Get clusters list',
  schema: {
    example: clusterBase as unknown as Cluster,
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
