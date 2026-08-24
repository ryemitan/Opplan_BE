import { HttpStatus } from '@nestjs/common';
import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { divisionBase } from '@common/response-samples/division.response';
import { departmentBase } from '@common/response-samples/department.response';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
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
    'Division demoted to a department or management unit; the new successor is returned',
  schema: {
    example: departmentBase,
  },
};

/**
 * AOP-7082 — the demotion route now has two 404 causes. `clusterId` became
 * required (AC 4.b.2) so it is validated on every request, not only the former
 * standalone branch, and the optional `divisionId` parent is a third lookup that
 * reports the same division code as the `:id` source. Swagger keys responses by
 * status, so they share one entry rather than colliding `@ApiResponse(404)`
 * decorators — same reason as `convertToDivisionNotFoundResponse` above.
 */
export const convertToDepartmentNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description:
    'Source Division not found, the requested target cluster does not exist, or the optional target parent division does not exist',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND.message,
      error: 'NotFound',
    },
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

/** The downgrade preflight takes no body, so its only 404 cause is the source. */
export const downgradePreflightNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'Source Division not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND.message,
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
