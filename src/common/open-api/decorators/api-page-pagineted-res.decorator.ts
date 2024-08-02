import { Type, applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiOkResponse, getSchemaPath } from '@nestjs/swagger';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';

export const ApiPagePaginatedRes = <DataDto extends Type<unknown>>(
  DataDto: DataDto,
): MethodDecorator =>
  applyDecorators(
    ApiExtraModels(() => PaginationOutputEntity, DataDto),
    ApiOkResponse({
      schema: {
        allOf: [
          { $ref: getSchemaPath(PaginationOutputEntity) },
          {
            properties: {
              rows: {
                type: 'array',
                items: { $ref: getSchemaPath(DataDto) },
              },
              count: { type: 'number' },
            } satisfies ProduceConditionsMapper<
              PaginationOutputEntity<DataDto>
            >,
          },
        ],
      },
    }),
  );

type ProduceConditionsMapper<T> = {
  [K in keyof T]: any;
};
