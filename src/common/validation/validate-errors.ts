import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';
import { SYSTEM_ERROR_VOCABULARY } from '@common/error-vocabularies/system.error.vocabulary';
import { ICommonErrorInterface } from '@common/interfaces/error.interface';
import { validateUniqueApiErrorCodesAcrossFiles } from '@common/helpers/error-code.validation';

const errorFiles = [COMMON_ERROR_VOCABULARY, SYSTEM_ERROR_VOCABULARY];

export const duplicateErrors = validateUniqueApiErrorCodesAcrossFiles(
  errorFiles as unknown as ICommonErrorInterface[],
);
