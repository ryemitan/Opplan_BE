import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { divisionBase } from '@common/response-samples/division.response';
import { departmentBase } from '@common/response-samples/department.response';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';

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

export const conversionBlockedResponse: IBaseResponseSample = {
  status: 400,
  description:
    'Conversion blocked — a current/future-year OP plan is not yet Cleared, in Executive Review, or Approved',
  schema: {
    example: {
      error_code:
        ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS
          .error_code,
      message:
        ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS
          .message,
    },
  },
};
