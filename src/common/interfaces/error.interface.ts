export interface ErrorDetail {
  error_code: number;
  message: string;
}

export interface ICommonError {
  [key: string]: ErrorDetail;
}

export interface IDuplicateErrorDetail {
  error_code: number;
  count: number;
}

export interface ICommonErrorVocabulary {
  ENTITY_NOT_FOUND: ErrorDetail;
  FORBIDDEN: ErrorDetail;
  DUPLICATE_SHORT_NAME: ErrorDetail;
  ENTITY_WITH_ASSIGNED_USERS_CAN_NOT_BE_DELETED: ErrorDetail;
}

export interface ISystemErrorVocabulary {
  DUPLICATE_ERROR_CODE: ErrorDetail;
}

export interface IContentErrorVocabulary {
  EMPTY_FILE_PROVIDED: ErrorDetail;
  MAX_FILE_SIZE_REACHED: ErrorDetail;
  INVALID_FILE_TYPE: ErrorDetail;
  DUPLICATE_EMAIL_IN_USERS_CSV: ErrorDetail;
  DUPLICATE_EMPLOYEE_ID_IN_USERS_CSV: ErrorDetail;
  NO_FILE_PROVIDED: ErrorDetail;
}

export interface IActivityErrorVocabulary {
  PARENT_ACTIVITY_NOT_FOUND: ErrorDetail;
  NOT_UNIQUE_NAME: ErrorDetail;
  WRONG_PARENT_ACTIVITY_TYPE: ErrorDetail;
  INITIATIVE_ACTIVITY_SHOULD_NOT_HAVE_PARENTS: ErrorDetail;
  ACTIVITY_NOT_FOUND: ErrorDetail;
}

export interface IObjectiveErrorVocabulary {
  NAME_IS_NOT_UNIQUE: ErrorDetail;
  FORBIDDEN_TO_CREATE_TIER_1_OBJECTIVE: ErrorDetail;
  FORBIDDEN_TO_CREATE_TIER_1_75_OBJECTIVE: ErrorDetail;
  FORBIDDEN_TO_CREATE_TIER_2_OBJECTIVE: ErrorDetail;
  SOME_DIVISIONS_NOT_EXISTS: ErrorDetail;
  SOME_DEPARTMENTS_NOT_EXISTS: ErrorDetail;
  THE_DEPARTMENT_IDS_IS_NOT_ALLOWED: ErrorDetail;
  THE_DIVISION_IDS_IS_NOT_ALLOWED: ErrorDetail;
}

export interface IUnitErrorVocabulary {
  UNIT_NOT_FOUND: ErrorDetail;
}

export interface IUserErrorVocabulary {
  USER_NOT_FOUND: ErrorDetail;
  EMAIL_ALREADY_EXISTS: ErrorDetail;
  EMPLOYEE_ID_ALREADY_EXISTS: ErrorDetail;
  ASSIGMENT_CLUSTER_CAN_HAVE_ONLY_SPECIFIED_ROLES: ErrorDetail;
  ASSIGMENT_DEPARTMENT_CAN_HAVE_ONLY_SPECIFIED_ROLES: ErrorDetail;
  ASSIGMENT_DIVISION_CAN_HAVE_ONLY_SPECIFIED_ROLES: ErrorDetail;
  WRONG_ASSIGNMENT_TYPE: ErrorDetail;
}

export interface IClusterErrorVocabulary {
  CLUSTER_NOT_FOUND: ErrorDetail;
  CLUSTER_CAN_NOT_BE_DELETED: ErrorDetail;
}

export interface IDivisionErrorVocabulary {
  DIVISION_NOT_FOUND: ErrorDetail;
  DIVISION_CAN_NOT_BE_DELETED: ErrorDetail;
}

export interface IDepartmentErrorVocabulary {
  DEPARTMENT_NOT_FOUND: ErrorDetail;
}

export interface IJobTitleErrorVocabulary {
  JOB_TITLE_WITH_SUCH_SHORT_NAME_ALREADY_EXISTS: ErrorDetail;
  JOB_TITLE_WITH_SUCH_FULL_NAME_ALREADY_EXISTS: ErrorDetail;
  JOB_TITLE_NOT_FOUND: ErrorDetail;
}

export interface IOperationPlanErrorVocabulary {
  WRONG_OPERATION_PLAN_ENTITY_TYPE: ErrorDetail;
  OPERATION_PLAN_NOT_FOUND: ErrorDetail;
  OPERATION_PLAN_ALREADY_EXISTS: ErrorDetail;
}

export interface IOperationPlanReviewErrorVocabulary {
  OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND: ErrorDetail;
  ACTIVE_REVIEW_IS_OPENED: ErrorDetail;
  CANNOT_FIND_REVIEW: ErrorDetail;
  ONLY_PLATFORM_ADMIN_CAN_APPROVE: ErrorDetail;
  ONLY_MANAGING_DIRECTOR_CAN_APPROVE: ErrorDetail;
  ONLY_HEAD_OF_DEPARTMENT_CAN_APPROVE: ErrorDetail;
  ONLY_PLATFORM_ADMIN_CAN_REJECT: ErrorDetail;
  ONLY_MANAGING_DIRECTOR_CAN_REJECT: ErrorDetail;
  ONLY_HEAD_OF_DEPARTMENT_CAN_REJECT: ErrorDetail;
}

export interface IRoleErrorVocabulary {
  WRONG_ROLE_TITLE: ErrorDetail;
  WRONG_ROLE_ASSIGNMENT_COMBINATION: ErrorDetail;
}
