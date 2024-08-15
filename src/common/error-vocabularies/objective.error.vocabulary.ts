import { IObjectiveErrorVocabulary } from '@common/interfaces/error.interface';

export const OBJECTIVE_ERROR_VOCABULARY: Readonly<IObjectiveErrorVocabulary> = {
  NAME_IS_NOT_UNIQUE: {
    error_code: 49,
    message: 'Objective with the name already exists',
  },
  FORBIDDEN_TO_CREATE_TIER_1_OBJECTIVE: {
    error_code: 50,
    message: 'Forbidden to create Tier 1 Objective',
  },
  FORBIDDEN_TO_CREATE_TIER_1_75_OBJECTIVE: {
    error_code: 51,
    message: 'Forbidden to create Tier 1.75 Objective',
  },
  FORBIDDEN_TO_CREATE_TIER_2_OBJECTIVE: {
    error_code: 52,
    message: 'Forbidden to create Tier 2 Objective',
  },
  SOME_DIVISIONS_NOT_EXISTS: {
    error_code: 53,
    message: 'Some divisions are not exists',
  },
  SOME_DEPARTMENTS_NOT_EXISTS: {
    error_code: 54,
    message: 'Some divisions are not exists',
  },
  THE_DEPARTMENT_IDS_IS_NOT_ALLOWED: {
    error_code: 55,
    message: 'The department ids is not allowed: []',
  },
  THE_DIVISION_IDS_IS_NOT_ALLOWED: {
    error_code: 56,
    message: 'The division ids is not allowed: []',
  },
};
