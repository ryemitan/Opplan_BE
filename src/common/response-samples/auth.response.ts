import { HttpStatus } from '@nestjs/common';

export const unauthorizedExceptionResponse = {
  status: HttpStatus.UNAUTHORIZED,
  description: 'Unauthorized',
  schema: {
    example: {
      statusCode: HttpStatus.UNAUTHORIZED,
      message: 'Wrong credentials',
      error: 'Unauthorized',
    },
  },
};
