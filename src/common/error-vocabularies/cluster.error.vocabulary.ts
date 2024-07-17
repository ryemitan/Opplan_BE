import { IClusterErrorVocabulary } from '@common/interfaces/error.interface';

export const CLUSTER_ERROR_VOCABULARY: IClusterErrorVocabulary = Object.freeze({
  CLUSTER_NOT_FOUND: {
    error_code: 9,
    message: 'Cluster not found',
  },
});
