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
