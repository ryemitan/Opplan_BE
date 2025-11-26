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

// not implemented yet
// export const uploadWorkEntitiesViaCSVResponse: {
//   status: number;
//   description: string;
//   schema: {
//     example: {
//       success: boolean;
//       uploaded: number;
//     };
//   };
// } = {
//   status: 200,
//   description: 'Upload work entities via csv',
//   schema: {
//     example: {
//       success: true,
//       uploaded: 10,
//     },
//   },
// };
