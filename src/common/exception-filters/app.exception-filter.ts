import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErrorResponseEntity } from '@common/open-api/entities/error-response.entity';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private logger = new Logger(AllExceptionsFilter.name);

  constructor() {}

  catch(exception: HttpException | Error, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const { url } = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const httpStatus =
      exception instanceof HttpException ? exception.getStatus() : 500;

    if (httpStatus >= 400 && httpStatus < 500) {
      this.logger.warn(exception, { url });
    }
    if (httpStatus >= 500) {
      this.logger.error(exception, { url });
    }

    const responsePayload = this.mapExceptionToErrResponseEntity(exception);

    response.status(httpStatus).send(responsePayload);
  }

  private mapExceptionToErrResponseEntity(
    exception: HttpException | Error,
  ): ErrorResponseEntity {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();

      if (typeof response === 'string') {
        const statusCode = exception.getStatus();
        const name = exception.name;

        return {
          statusCode,
          error: name,
          message: exception.message,
        };
      }

      return response as ErrorResponseEntity;
    }

    return {
      statusCode: 500,
      error: 'Internal server error',
      message: exception.message,
    };
  }
}
