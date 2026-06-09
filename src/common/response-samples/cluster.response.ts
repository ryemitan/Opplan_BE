import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { userBaseWithoutJoins } from '@common/response-samples/user.response';
import { HttpStatus } from '@nestjs/common';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import {
  IClusterBaseResponse,
  IClusterWithoutJoins,
} from '@common/interfaces/cluster.interface';
import { divisionWithoutJoins } from '@common/response-samples/division.response';
import { departmentBaseWithoutJoins } from '@common/response-samples/department.response';

export const createClusterResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create cluster',
  schema: {
    example: { id: 1 },
  },
};

export const updateClusterResponse: IBaseResponseSample = {
  status: 200,
  description: 'Update cluster',
};

export const clusterWithoutJoins: IClusterWithoutJoins = {
  id: 1,
  shortName: 'test',
  fullName: 'test',
  executiveId: 1,
  reportingToClusterId: null,
  reportingTo: null,
  isPresidentialCluster: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const clusterBase: IClusterBaseResponse = {
  ...clusterWithoutJoins,
  personalAssistant: [userBaseWithoutJoins],
  delegatedAuthority: [userBaseWithoutJoins],
  officeManager: [userBaseWithoutJoins],
  specialAssistant: [userBaseWithoutJoins],
  executive: userBaseWithoutJoins,
  divisions: divisionWithoutJoins,
  departments: departmentBaseWithoutJoins,
};

export const getClustersListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      multipleRootClusters: boolean;
      rows: IClusterBaseResponse[];
    };
  };
} = {
  status: 200,
  description: 'Get clusters list',
  schema: {
    example: {
      count: 2,
      multipleRootClusters: false,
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

export const validateReportingToResponse: IBaseResponseSample = {
  status: 200,
  description: 'Validate Reporting To cluster selection',
  schema: {
    example: { isValid: true },
  },
};
