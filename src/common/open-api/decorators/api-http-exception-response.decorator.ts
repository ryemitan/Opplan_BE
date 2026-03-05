import { HttpException, applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { ContentObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { ErrorResponseEntity } from '@common/open-api/entities/error-response.entity';
import { TConstructor } from '@common/types/constructor.type';

export const ApiHttpExceptionRes = <E extends TConstructor<HttpException>>(
  HttpExceptionConstructor: E,
  ...descriptions: string[]
): MethodDecorator => {
  const exception = new HttpExceptionConstructor();
  const status = exception.getStatus();

  return applyDecorators(
    ApiExtraModels(ErrorResponseEntity),
    ApiResponse({
      status,
      content: getContent(HttpExceptionConstructor, descriptions),
    }),
  );
};

// eslint-disable-next-line max-lines-per-function
function getContent<E extends TConstructor<HttpException>>(
  HttpExceptionConstructor: E,
  descriptions: string[] = [],
): ContentObject {
  if (!descriptions.length || descriptions.length === 1) {
    const description = descriptions.at(0) ?? undefined;
    const exception = new HttpExceptionConstructor(description);

    const status = exception.getStatus();
    const message = getExceptionResponse(exception).error ?? exception.name;
    const exampleDescription = exception.message;

    return {
      'application/json': {
        schema: {
          $ref: getSchemaPath(ErrorResponseEntity),
        },
        example: {
          statusCode: status,
          message: exampleDescription,
          error: message,
        } satisfies ErrorResponseEntity,
      },
    };
  }

  return {
    'application/json': {
      schema: {
        oneOf: descriptions.map(() => {
          return {
            $ref: getSchemaPath(ErrorResponseEntity),
          };
        }),
      },
      examples: Object.fromEntries(
        descriptions.map((description) => {
          const exception = new HttpExceptionConstructor(description);

          const status = exception.getStatus();
          const message =
            getExceptionResponse(exception).error ?? exception.name;
          const exampleDescription = description ?? exception.message;

          return [
            description,
            {
              value: {
                statusCode: status,
                message: exampleDescription,
                error: message,
              } satisfies ErrorResponseEntity,
            },
          ];
        }),
      ),
    },
  };
}

function getExceptionResponse(exception: HttpException): IExceptionResponse {
  const exceptionResponse = exception.getResponse();

  if (typeof exceptionResponse === 'string') {
    return {
      error: 'Internal Server Error',
      message: exceptionResponse,
    };
  }

  return exceptionResponse as IExceptionResponse;
}

interface IExceptionResponse {
  error: string;
  message: string;
}
