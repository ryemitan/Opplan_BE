import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { ITargetTypeBase } from '@common/interfaces/target-type.interface';
import { HttpStatus } from '@nestjs/common';
import { TARGET_TYPE_ERROR_VOCABULARY } from '@common/error-vocabularies/target-type.error.vocabulary';

export const targetTypeBase = {
  id: 1,
  title: 'date',
  dataType: 'date',
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const getTargetTypesListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: ITargetTypeBase[];
    };
  };
} = {
  status: 200,
  description: 'Get target types list',
  schema: {
    example: {
      count: 1,
      rows: [targetTypeBase],
    },
  },
};

export const getTargetTypeResponse: IBaseResponseSample & {
  schema: {
    example: ITargetTypeBase;
  };
} = {
  status: 200,
  description: 'Get target type',
  schema: {
    example: targetTypeBase,
  },
};

export const targetTypeNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'Target type not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: TARGET_TYPE_ERROR_VOCABULARY.NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};
