import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const OBJECTIVE_ERROR_VOCABULARY = {
  NAME_IS_NOT_UNIQUE: {
    error_code: 49,
    message: 'Objective with the name already exists',
  },
  FORBIDDEN_TO_CREATE_TIER_1_OBJECTIVE: {
    error_code: 50,
    message: 'Forbidden to create Tier 1 Objective',
  },
  FORBIDDEN_TO_CREATE_TIER_2_5_OBJECTIVE: {
    error_code: 51,
    message: 'Forbidden to create Tier 2.5 Objective',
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
  DIVISION_ID_SHOULD_BE_SET_FOR_TIER_2: {
    error_code: 57,
    message: 'divisionId should be set for tier 2 objective',
  },
  DEPARTMENT_ID_SHOULD_BE_SET_FOR_TIER_2: {
    error_code: 58,
    message: 'departmentId should be set for tier 2 objective',
  },
  UNKNOWN_TIER_ID: {
    error_code: 59,
    message: 'Unknown Tier Id',
  },
  NOT_ALLOWED_TO_ACCESS_OBJECTIVE: {
    error_code: 60,
    message: 'Not allowed to access the objective',
  },
  NOT_FOUND: {
    error_code: 61,
    message: 'Objective not found',
  },
  FORBIDDEN_TO_UPDATE_TIER_1_OBJECTIVE: {
    error_code: 62,
    message: 'Forbidden to update Tier 1 Objective',
  },
  FORBIDDEN_TO_UPDATE_TIER_2_5_OBJECTIVE: {
    error_code: 63,
    message: 'Forbidden to update Tier 2.5 Objective',
  },
  FORBIDDEN_TO_UPDATE_TIER_2_OBJECTIVE: {
    error_code: 64,
    message: 'Forbidden to update Tier 2 Objective',
  },
  OBJECTIVE_CAN_NOT_BE_DELETED: {
    error_code: 72,
    message: 'Objective can not be deleted because it used in OP',
  },
  OBJECTIVE_CAN_NOT_BE_UPDATED: {
    error_code: 75,
    message: 'Objective can not be updated because it used in OP',
  },
  PARENT_IDS_SHOULD_BE_SET_FOR_TIER_2: {
    error_code: 100,
    message: 'parentIds should be set for tier 2 objective',
  },
  PARENT_IDS_ARE_NOT_VALID: {
    error_code: 101,
    message: 'parentIds are not valid',
  },
  OBJECTIVE_CAN_NOT_BE_UPDATED_INVALID_INPUT: {
    error_code: 105,
    message: 'Objective can not be updated because of invalid input',
  },
  OBJECTIVE_CAN_NOT_BE_EDITED_HAS_CHILDREN: {
    error_code: 107,
    message: 'Objective can not be edited because it has children',
  },
  WRONG_OBJECTIVE_ENTITY_TYPE: {
    error_code: 108,
    message: 'Wrong objective entity type',
  },
  OBJECTIVE_CAN_NOT_BE_EDITED_HAS_CHILDREN_OR_PARENT: {
    error_code: 144,
    message:
      'Objective can not be edited because it has children/parent elements',
  },
  OBJECTIVE_RESPONSIBLE_CAN_NOT_BE_UPDATED_OBJECTIVE_HAS_CHILDREN_OR_PARENT: {
    error_code: 145,
    message:
      'Objective responsible can not be updated because objective has children/parent elements',
  },
  OBJECTIVE_ALREADY_RETIRED: {
    error_code: 180,
    message: 'Objective is already retired',
  },
  OBJECTIVE_NOT_RETIRED: {
    error_code: 181,
    message: 'Objective is not retired',
  },
  OBJECTIVE_CANNOT_RETIRE_USED_IN_ACTIVE_OP: {
    error_code: 182,
    message:
      'This objective is used in an active OP Plan and cannot be retired.',
  },
  OBJECTIVE_CANNOT_RETIRE_NEVER_USED_IN_OP: {
    error_code: 183,
    message:
      'You can only retire objectives used in past OP Plans. Consider deleting this objective',
  },
  OBJECTIVE_CANNOT_RETIRE_ACTIVE_CHILDREN: {
    error_code: 185,
    message: 'Retire all child objectives before retiring this one.',
  },
  OBJECTIVE_CANNOT_ASSIGN_RETIRED: {
    error_code: 184,
    message: 'Retired objectives cannot be assigned to an operation plan',
  },
} as const satisfies IErrorVocabulary;
