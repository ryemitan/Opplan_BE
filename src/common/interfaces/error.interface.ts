export interface ErrorDetail {
  error_code: number;
  message: string;
}

export interface ICommonErrorInterface {
  [key: string]: ErrorDetail;
}

export interface IDuplicateErrorDetail {
  error_code: number;
  count: number;
}

export interface ICommonErrorVocabularyInterface {
  ENTITY_NOT_FOUND: ErrorDetail;
  FORBIDDEN: ErrorDetail;
}

export interface ISystemErrorVocabularyInterface {
  DUPLICATE_ERROR_CODE: ErrorDetail;
}

export interface IContentErrorVocabularyInterface {
  EMPTY_FILE_PROVIDED: ErrorDetail;
  MAX_FILE_SIZE_REACHED: ErrorDetail;
  INVALID_FILE_TYPE: ErrorDetail;
  DUPLICATE_EMAIL_IN_USERS_CSV: ErrorDetail;
}

export interface IUserErrorVocabularyInterface {
  USER_NOT_FOUND: ErrorDetail;
}

export interface IClusterErrorVocabularyInterface {
  CLUSTER_NOT_FOUND: ErrorDetail;
  CLUSTER_CAN_NOT_BE_DELETED: ErrorDetail;
}

export interface IDivisionErrorVocabularyInterface {
  DIVISION_NOT_FOUND: ErrorDetail;
  DIVISION_CAN_NOT_BE_DELETED: ErrorDetail;
}

export interface IDepartmentErrorVocabulary {
  DEPARTMENT_NOT_FOUND: ErrorDetail;
}
