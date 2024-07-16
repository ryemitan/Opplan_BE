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
