import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { HttpStatus } from '@nestjs/common';
import { EActivityType } from '@common/enums/activity-type.enum';

export const createActivityResponse: IBaseResponseSample = {
  status: HttpStatus.CREATED,
  description: 'Create activity',
};

export const parentActivityNotFound: IBaseResponseSample = {
  status: HttpStatus.NOT_FOUND,
  description: 'Parent activity is not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: 'Parent activity is not found',
      error: 'Not Found',
    },
  },
};

export const parentWrongType: IBaseResponseSample = {
  status: HttpStatus.BAD_REQUEST,
  description: 'Wrong parent activity type',
  schema: {
    example: {
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Wrong parent activity type',
      error: 'Bad Request',
    },
  },
};

export const parentShouldNotBePresent: IBaseResponseSample = {
  status: HttpStatus.BAD_REQUEST,
  description: `Activity with type ${EActivityType.INITIATIVE} should not have parents`,
  schema: {
    example: {
      statusCode: HttpStatus.BAD_REQUEST,
      message: `Activity with type ${EActivityType.INITIATIVE} should not have parents`,
      error: 'Bad Request',
    },
  },
};
