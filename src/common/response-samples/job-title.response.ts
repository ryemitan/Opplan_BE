import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';

export const createJobTitleResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create job title',
  schema: {
    example: {
      id: 1,
      shortName: 'CEO',
      fullName: 'Chef Executive Officer',
      updatedAt: '2024-07-17T10:59:48.317Z',
      createdAt: '2024-07-17T10:59:48.317Z',
    },
  },
};
