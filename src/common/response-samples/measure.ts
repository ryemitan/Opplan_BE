import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { HttpStatus } from '@nestjs/common';
import { IMeasureBase } from '@common/interfaces/measure.interface';
import { MEASURE_ERROR_VOCABULARY } from '@common/error-vocabularies/measure.error.vocabulary';
import { targetTypeBase } from '@common/response-samples/target-type';

export const measureBase: IMeasureBase = {
  id: 1,
  targetTypeId: 2,
  measureId: 'AFB-KPI-1',
  measureName: 'test',
  description: 'description',
  createdAt: new Date(),
  updatedAt: new Date(),
  targetType: targetTypeBase,
  hasOpPlan: false,
};

export const createMeasureResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create measure',
  schema: {
    example: { id: 1 },
  },
};

export const getMeasuresListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: IMeasureBase[];
    };
  };
} = {
  status: 200,
  description: 'Get measure list',
  schema: {
    example: {
      count: 1,
      rows: [measureBase],
    },
  },
};

export const getMeasureResponse: IBaseResponseSample & {
  schema: {
    example: IMeasureBase;
  };
} = {
  status: 200,
  description: 'Get measure',
  schema: {
    example: { ...measureBase, opTitles: ['test'] },
  },
};

export const measureNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'Measure not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: MEASURE_ERROR_VOCABULARY.NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

export const updateMeasureResponse: IBaseResponseSample = {
  status: 200,
  description: 'Update measure',
};

export const deleteMeasureResponse: IBaseResponseSample = {
  status: 200,
  description: 'Delete measure',
};
