import { HttpStatus } from '@nestjs/common';

export class ErrorResponseEntity {
  statusCode: HttpStatus;
  message: string;
  error: string;
}
