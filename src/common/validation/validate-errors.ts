import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';
import { SYSTEM_ERROR_VOCABULARY } from '@common/error-vocabularies/system.error.vocabulary';
import { IErrorVocabulary } from '@common/interfaces/error.interface';
import { validateUniqueApiErrorCodesAcrossFiles } from '@common/helpers/error-code.validation';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { JOB_TITLE_ERROR_VOCABULARY } from '@common/error-vocabularies/job-title.error.vocabulary';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { ACTIVITY_ERROR_VOCABULARY } from '@common/error-vocabularies/activity.error.vocabulary';
import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';
import { UNIT_ERROR_VOCABULARY } from '@common/error-vocabularies/unit.error.vocabulary';
import { OBJECTIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/objective.error.vocabulary';
import { AUDIT_LOG_ERROR_VOCABULARY } from '@common/error-vocabularies/audit-log.error.vocabulary';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';
import { TIER_ERROR_VOCABULARY } from '@common/error-vocabularies/tier.error.vocabulary';
import { OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-validation.error.vocabulary';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';

const errorVocabularies = [
  COMMON_ERROR_VOCABULARY,
  SYSTEM_ERROR_VOCABULARY,
  CONTENT_ERROR_VOCABULARY,
  USER_ERROR_VOCABULARY,
  CLUSTER_ERROR_VOCABULARY,
  DIVISION_ERROR_VOCABULARY,
  DEPARTMENT_ERROR_VOCABULARY,
  JOB_TITLE_ERROR_VOCABULARY,
  OPERATION_PLAN_ERROR_VOCABULARY,
  ACTIVITY_ERROR_VOCABULARY,
  OPERATION_PLAN_REVIEW_ERROR_VOCABULARY,
  UNIT_ERROR_VOCABULARY,
  OBJECTIVE_ERROR_VOCABULARY,
  AUDIT_LOG_ERROR_VOCABULARY,
  OP_PLAN_TEMPLATE_ERROR_VOCABULARY,
  TIER_ERROR_VOCABULARY,
  OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY,
  ENTITY_CONVERSION_ERROR_VOCABULARY,
];

export const duplicateErrors = validateUniqueApiErrorCodesAcrossFiles(
  errorVocabularies as IErrorVocabulary[],
);
