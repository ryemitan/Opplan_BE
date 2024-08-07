import { IOperationPlanErrorVocabulary } from '@common/interfaces/error.interface';

export const OPERATION_PLAN_ERROR_VOCABULARY: IOperationPlanErrorVocabulary =
  Object.freeze({
    WRONG_OPERATION_PLAN_ENTITY_TYPE: {
      error_code: 16,
      message: 'Wrong operation plan entity type',
    },
    OPERATION_PLAN_NOT_FOUND: {
      error_code: 17,
      message: 'Operation plan not found',
    },
    OPERATION_PLAN_ALREADY_EXISTS: {
      error_code: 33,
      message: 'Operation plan already exists',
    },
  });
