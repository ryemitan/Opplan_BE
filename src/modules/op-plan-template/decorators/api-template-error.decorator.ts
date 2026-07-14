import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { ErrorResponseEntity } from '@common/open-api/entities/error-response.entity';
import {
  OpPlanTemplateErrorEntity,
  OpPlanTemplateLockConflictEntity,
  OpPlanTemplateMissingElementsEntity,
} from '@modules/op-plan-template/entities/op-plan-template-error.entity';

const SAMPLE_EDITING_USER = { id: 2, firstName: 'Jane', lastName: 'Roe' };
const SAMPLE_MISSING_ELEMENTS = ['Budget', 'Manpower Table'];

interface DomainErrorExample {
  vocab: { error_code: number; message: string };
  withEditingUser?: boolean;
  withMissingElements?: boolean;
}

export const ApiTemplateErrorResponse = (
  status: number,
  examples: DomainErrorExample[],
  options: { withValidation?: boolean } = {},
): MethodDecorator => {
  const hasLockConflict = examples.some((e) => e.withEditingUser);
  const hasMissingElements = examples.some((e) => e.withMissingElements);
  const hasPlain = examples.some(
    (e) => !e.withEditingUser && !e.withMissingElements,
  );

  const refs: string[] = [];
  if (hasPlain) {
    refs.push(getSchemaPath(OpPlanTemplateErrorEntity));
  }
  if (hasLockConflict) {
    refs.push(getSchemaPath(OpPlanTemplateLockConflictEntity));
  }
  if (hasMissingElements) {
    refs.push(getSchemaPath(OpPlanTemplateMissingElementsEntity));
  }
  if (options.withValidation) {
    refs.push(getSchemaPath(ErrorResponseEntity));
  }

  const domainExamples = Object.fromEntries(
    examples.map((e) => {
      const message = e.withMissingElements
        ? e.vocab.message.replace(
            '{elements}',
            SAMPLE_MISSING_ELEMENTS.join(', '),
          )
        : e.vocab.message;
      return [
        `error_code ${e.vocab.error_code}`,
        {
          value: {
            error_code: e.vocab.error_code,
            message,
            ...(e.withEditingUser ? { editingUser: SAMPLE_EDITING_USER } : {}),
            ...(e.withMissingElements
              ? { missingElements: SAMPLE_MISSING_ELEMENTS }
              : {}),
          },
        },
      ];
    }),
  );

  const validationExample = options.withValidation
    ? {
        'validation error': {
          value: {
            statusCode: 400,
            message: ['Invalid MongoDB ObjectId'],
            error: 'Bad Request',
          },
        },
      }
    : {};

  return applyDecorators(
    ApiExtraModels(
      OpPlanTemplateErrorEntity,
      OpPlanTemplateLockConflictEntity,
      OpPlanTemplateMissingElementsEntity,
      ErrorResponseEntity,
    ),
    ApiResponse({
      status,
      content: {
        'application/json': {
          schema:
            refs.length > 1
              ? { oneOf: refs.map((ref) => ({ $ref: ref })) }
              : { $ref: refs[0] },
          examples: { ...domainExamples, ...validationExample },
        },
      },
    }),
  );
};
