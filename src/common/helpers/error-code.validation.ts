import {
  ICommonErrorInterface,
  IDuplicateErrorDetail,
} from '@common/interfaces/error.interface';

export const validateUniqueApiErrorCodesAcrossFiles = (
  errorFiles: ICommonErrorInterface[],
) => {
  const apiErrorCodes = new Map<number, number>();
  const duplicates: IDuplicateErrorDetail[] = [];

  for (const errors of errorFiles) {
    for (const key in errors) {
      const error = errors[key];
      if (error.error_code !== undefined) {
        if (apiErrorCodes.has(error.error_code)) {
          apiErrorCodes.set(
            error.error_code,
            apiErrorCodes.get(error.error_code)! + 1,
          );
        } else {
          apiErrorCodes.set(error.error_code, 1);
        }
      }
    }
  }

  apiErrorCodes.forEach((count, code) => {
    if (count > 1) {
      duplicates.push({
        error_code: code,
        count: count,
      });
    }
  });

  return duplicates;
};
