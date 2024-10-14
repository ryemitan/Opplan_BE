import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const CLUSTER_ERROR_VOCABULARY = {
  CLUSTER_NOT_FOUND: {
    error_code: 9,
    message: 'Cluster not found',
  },
  CLUSTER_CAN_NOT_BE_DELETED: {
    error_code: 15,
    message: 'Cluster with associations can not be deleted',
  },
} as const satisfies IErrorVocabulary;
