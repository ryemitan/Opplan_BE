import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';

const baseOpVersion = {
  _id: '66f3f187d026e7d3dd4a2029',
  entityType: 'Department',
  entityId: 1,
  year: 2025,
  title: 'Main Department (DEP) 2025 Operational Plan',
  status: 'approved',
  sections: {},
  changedByUser: 1,
  createdByUser: 1,
  onEdit: false,
  documentId: '66cf307fc1603ec84d03a97d',
  version: 'version 1',
  versionCreatedBy: 'John Wick',
  createdAt: '2024-09-25T11:18:31.651Z',
  updatedAt: '2024-09-25T11:18:31.651Z',
  __v: 0,
};

export const getOpPlanListResponse: IBaseResponseSample = {
  status: 200,
  description: 'Get operation plan versions list',
  schema: {
    example: {
      count: 1,
      rows: [baseOpVersion],
    },
  },
};

export const getOpPlanVersionResponse: IBaseResponseSample = {
  status: 200,
  description: 'Get operation plan version',
  schema: {
    example: baseOpVersion,
  },
};
