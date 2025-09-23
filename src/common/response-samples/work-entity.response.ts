import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';

export const getEntitiesForWorkEntities: IBaseResponseSample = {
  status: 200,
  description:
    'Get departments and divisions for Executive/Platform admin role',
  schema: {
    example: {
      divisionsIds: [
        {
          id: 1,
          shortName: 'String',
          fullName: 'String',
        },
      ],
      departmentsIds: [
        {
          id: 1,
          shortName: 'String',
          fullName: 'String',
        },
      ],
    },
  },
};
