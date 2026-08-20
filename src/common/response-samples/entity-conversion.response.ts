import { HttpStatus } from '@nestjs/common';
import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { divisionBase } from '@common/response-samples/division.response';
import { departmentBase } from '@common/response-samples/department.response';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';

export const convertDepartmentToDivisionResponse: IBaseResponseSample = {
  status: 201,
  description:
    'Department promoted to a division; the new division is returned',
  schema: {
    example: divisionBase,
  },
};

export const convertDivisionToDepartmentResponse: IBaseResponseSample = {
  status: 201,
  description:
    'Division demoted to a department; the new department is returned',
  schema: {
    example: departmentBase,
  },
};

/**
 * AOP-6910 — the promotion route has two 404 causes (the `:id` source and the
 * body's `clusterId`). Swagger keys responses by status, so they share one
 * entry rather than two colliding `@ApiResponse(404)` decorators.
 */
export const convertToDivisionNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description:
    'Source Department / Management Unit not found, or the requested target cluster does not exist',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

/** The preflight takes no `clusterId`, so its only 404 cause is the source. */
export const upgradePreflightNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'Source Department / Management Unit not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

/**
 * AOP-6910 — the promotion route has several 400 causes and Swagger keys
 * responses by status, so they share one entry (see the 404 note above). The
 * `missingYears` field is only present on the 282 variant.
 */
export const conversionBlockedResponse: IBaseResponseSample = {
  status: 400,
  description: [
    'Conversion blocked. Causes:',
    `${ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS.error_code} — an OP plan (any year, past included) is not yet Cleared, in Executive Review, or Approved;`,
    `${ENTITY_CONVERSION_ERROR_VOCABULARY.MISSING_OP_PLAN_YEARS_NOT_ACKNOWLEDGED.error_code} — the source is missing OP plans for one or more years between 2024 and the current year and acknowledgeMissingPlans was not set (the offending years are returned in missingYears);`,
    `${ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code} — the source is already archived.`,
  ].join(' '),
  schema: {
    example: {
      error_code:
        ENTITY_CONVERSION_ERROR_VOCABULARY
          .MISSING_OP_PLAN_YEARS_NOT_ACKNOWLEDGED.error_code,
      message:
        ENTITY_CONVERSION_ERROR_VOCABULARY
          .MISSING_OP_PLAN_YEARS_NOT_ACKNOWLEDGED.message,
      missingYears: [2025, 2026],
    },
  },
};
