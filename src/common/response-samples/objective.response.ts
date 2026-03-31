import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import {
  IDepartmentBaseResponse,
  IDepartmentBaseResponseWithoutJoins,
} from '@common/interfaces/department.interface';
import { departmentBaseWithoutJoins } from '@common/response-samples/department.response';
import { IDivisionWithoutJoins } from '@common/interfaces/division.interface';
import { divisionWithoutJoins } from '@common/response-samples/division.response';

export const createObjectiveResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create objective',
  schema: {
    example: { id: 1 },
  },
};

export const getObjectiveEntitiesResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      divisions: IDivisionWithoutJoins[];
      departments: IDepartmentBaseResponseWithoutJoins[];
    };
  };
} = {
  status: 200,
  description: 'Get objective entities',
  schema: {
    example: {
      count: 1,
      divisions: [divisionWithoutJoins],
      departments: [departmentBaseWithoutJoins],
    },
  },
};
