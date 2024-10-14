export interface ErrorDetail {
  error_code: number;
  message: string;
}

export interface IDuplicateErrorDetail {
  error_code: number;
  count: number;
}

export interface IErrorVocabulary {
  [key: string]: ErrorDetail;
}
