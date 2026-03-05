import { applyDecorators } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiProduces,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';

export function ApiCsvDownload(summary: string, okDescription: string) {
  return applyDecorators(
    ApiOperation({ summary }),
    ApiProduces('text/csv'),
    ApiOkResponse({
      status: 200,
      description: okDescription,
      schema: {
        type: 'string',
        format: 'binary',
      },
    }),
    ApiNotFoundResponse({ status: 404, description: 'File not found' }),
  );
}

export function ApiTemplateDownload(summary: string, okDescription: string) {
  return applyDecorators(
    ApiOperation({ summary }),
    ApiProduces(
      'text/csv',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ),
    ApiOkResponse({
      status: 200,
      description: okDescription,
      content: {
        'text/csv': { schema: { type: 'string', format: 'binary' } },
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
          schema: { type: 'string', format: 'binary' },
        },
      },
    }),
    ApiNotFoundResponse({ status: 404, description: 'File not found' }),
  );
}

export function ApiFileUpload(
  summary = 'Upload import file',
  mimeTypes: string[] = [],
  extraProps: Record<string, any> = {},
  extraRequired: string[] = [],
) {
  const properties = {
    file: { type: 'string', format: 'binary' },
    ...extraProps,
  };
  const required = ['file', ...extraRequired];

  return applyDecorators(
    ApiOperation({ summary }),
    ApiConsumes('multipart/form-data'),
    ApiProduces('application/json', ...mimeTypes),
    ApiBody({
      schema: {
        type: 'object',
        properties,
        required,
      },
    }),
  );
}

export function ApiFileDownload(summary: string, okDescription: string) {
  return applyDecorators(
    ApiOperation({ summary }),
    ApiProduces(
      'text/csv',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ),
    ApiOkResponse({
      status: 200,
      description: okDescription,
      content: {
        'text/csv': { schema: { type: 'string', format: 'binary' } },
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
          schema: { type: 'string', format: 'binary' },
        },
      },
    }),
    ApiNotFoundResponse({ status: 404, description: 'File not found' }),
  );
}
