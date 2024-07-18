import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';
import { SYSTEM_ERROR_VOCABULARY } from '@common/error-vocabularies/system.error.vocabulary';
import { ICommonErrorInterface } from '@common/interfaces/error.interface';
import { validateUniqueApiErrorCodesAcrossFiles } from '@common/helpers/error-code.validation';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';

const errorFiles = [
  COMMON_ERROR_VOCABULARY,
  SYSTEM_ERROR_VOCABULARY,
  CONTENT_ERROR_VOCABULARY,
  USER_ERROR_VOCABULARY,
  CLUSTER_ERROR_VOCABULARY,
  DIVISION_ERROR_VOCABULARY,
  DEPARTMENT_ERROR_VOCABULARY,
];

export const duplicateErrors = validateUniqueApiErrorCodesAcrossFiles(
  errorFiles as unknown as ICommonErrorInterface[],
);
