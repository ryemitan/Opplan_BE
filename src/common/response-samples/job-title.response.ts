import { JOB_TITLE_ERROR_VOCABULARY } from '@common/error-vocabularies/job-title.error.vocabulary';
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

export const jobTitleShortNameExists: IBaseResponseSample = {
  status: 400,
  description: 'Job title with such a short name already exists',
  schema: {
    example: {
      error_code:
        JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_SHORT_NAME_ALREADY_EXISTS
          .error_code,
      message:
        JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_SHORT_NAME_ALREADY_EXISTS
          .message,
    },
  },
};

export const jobTitleFullNameExists: IBaseResponseSample = {
  status: 400,
  description: 'Job title with such a full name already exists',
  schema: {
    example: {
      error_code:
        JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_FULL_NAME_ALREADY_EXISTS
          .error_code,
      message:
        JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_FULL_NAME_ALREADY_EXISTS
          .message,
    },
  },
};

export const getJobTitlesResponse: IBaseResponseSample = {
  status: 201,
  description: 'Get all job titles',
  schema: {
    example: {
      count: 1,
      rows: [
        {
          id: 1,
          shortName: 'CEO',
          fullName: 'Chef Ecexutive Officer',
          hasAssignedUsers: true,
          createdAt: '2024-07-17T11:29:33.294Z',
          updatedAt: '2024-07-17T11:29:33.294Z',
        },
      ],
    },
  },
};

export const updateJobTitlesResponse: IBaseResponseSample = {
  status: 201,
  description: 'Update job title',
  schema: {
    example: {
      id: 1,
      shortName: 'CEO',
      fullName: 'Chef Ecexutive Officer',
      createdAt: '2024-07-17T11:29:33.294Z',
      updatedAt: '2024-07-17T11:29:33.294Z',
    },
  },
};

export const deleteJobTitlesResponse: IBaseResponseSample = {
  status: 201,
  description: 'Delete job title',
};
