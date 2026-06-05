import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const CLUSTER_ERROR_VOCABULARY = {
  CLUSTER_NOT_FOUND: {
    error_code: 9,
    message: 'Cluster not found',
  },
  CLUSTER_CAN_NOT_BE_DELETED: {
    error_code: 15,
    message:
      'Cluster with linked clusters, subsidiaries, divisions, departments, or users cannot be deleted.',
  },
  REPORTING_TO_CLUSTER_NOT_FOUND: {
    error_code: 186,
    message: 'Reporting To cluster not found',
  },
  REPORTING_TO_CIRCULAR_DEPENDENCY: {
    error_code: 187,
    message:
      'Reporting To cluster would create a circular dependency in the hierarchy',
  },
  REPORTING_TO_EXCEEDS_MAX_DEPTH: {
    error_code: 188,
    message:
      'This cluster cannot be selected — it would exceed the 5-level hierarchy limit.',
  },
  INVALID_REPORTING_TO_CONFIGURATION: {
    error_code: 189,
    message:
      'Reporting To cluster is required when the cluster reports to another cluster',
  },
} as const satisfies IErrorVocabulary;
