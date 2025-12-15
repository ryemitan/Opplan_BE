import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { HttpStatus } from '@nestjs/common';

export const commonValidationErrorResponse = {
  status: HttpStatus.BAD_REQUEST,
  description: 'Validation error',
  schema: {
    example: {
      statusCode: HttpStatus.BAD_REQUEST,
      message: ['error message text'],
      error: 'Bad Request',
    },
  },
};

export const invalidFileTypeResponse = {
  status: HttpStatus.BAD_REQUEST,
  description: 'BadRequest',
  schema: {
    example: {
      statusCode: HttpStatus.BAD_REQUEST,
      message: CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE.message,
      error: 'BadRequest',
    },
  },
};
