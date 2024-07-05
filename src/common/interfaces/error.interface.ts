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
