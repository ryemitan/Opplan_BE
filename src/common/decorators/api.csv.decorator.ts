import { applyDecorators } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiProduces,
  // ApiConsumes,
  // ApiBody,
  // ApiResponse,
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

// not implemented yet
// export function ApiCsvUpload(summary = 'Upload CSV') {
//   return applyDecorators(
//     ApiOperation({ summary }),
//     ApiConsumes('multipart/form-data'),
//     ApiBody({
//       schema: {
//         type: 'object',
//         properties: { file: { type: 'string', format: 'binary' } },
//         required: ['file'],
//       },
//     }),
//   );
// }
