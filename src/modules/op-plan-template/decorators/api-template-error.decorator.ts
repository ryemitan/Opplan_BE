import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { ErrorResponseEntity } from '@common/open-api/entities/error-response.entity';
import {
  OpPlanTemplateErrorEntity,
  OpPlanTemplateLockConflictEntity,
} from '@modules/op-plan-template/entities/op-plan-template-error.entity';

const SAMPLE_EDITING_USER = { id: 2, firstName: 'Jane', lastName: 'Roe' };

interface DomainErrorExample {
  vocab: { error_code: number; message: string };
  withEditingUser?: boolean;
}

export const ApiTemplateErrorResponse = (
  status: number,
  examples: DomainErrorExample[],
  options: { withValidation?: boolean } = {},
): MethodDecorator => {
  const hasLockConflict = examples.some((e) => e.withEditingUser);

  const refs: string[] = [];
  if (examples.length) {
    refs.push(
      getSchemaPath(
        hasLockConflict
          ? OpPlanTemplateLockConflictEntity
          : OpPlanTemplateErrorEntity,
      ),
    );
  }
  if (options.withValidation) {
    refs.push(getSchemaPath(ErrorResponseEntity));
  }

  const domainExamples = Object.fromEntries(
    examples.map((e) => [
      `error_code ${e.vocab.error_code}`,
      {
        value: {
          error_code: e.vocab.error_code,
          message: e.vocab.message,
          ...(e.withEditingUser ? { editingUser: SAMPLE_EDITING_USER } : {}),
        },
      },
    ]),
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
