import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { HttpStatus } from '@nestjs/common';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { User } from '@common/database/models/user.model';

export const uploadUsersFromCSVResponse: {
  status: number;
  description: string;
  schema: {
    example: {
      success: boolean;
      duplicateEmails: string[];
      usersAdded: number;
    };
  };
} = {
  status: 200,
  description: 'Upload users from csv',
  schema: {
    example: {
      success: true,
      duplicateEmails: [],
      usersAdded: 10,
    },
  },
};

export const invalidFileTypeResponse = {
  status: HttpStatus.BAD_REQUEST,
  description: 'BadRequest',
  schema: {
    example: {
      statusCode: HttpStatus.BAD_REQUEST,
      message: CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE.message,
      error: 'BadRequest',
    },
  },
};

export const userNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: 'User not found',
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: USER_ERROR_VOCABULARY.USER_NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

export const userBaseResponse: Partial<User> = {
  id: 1,
  firstName: 'test',
  lastName: 'test',
  email: 'test@gmail.com',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const getUsersResponse: IBaseResponseSample = {
  status: 201,
  description: 'Get all users',
  schema: {
    example: {
      count: 1,
      rows: [
        {
          id: 1,
          firstName: 'John',
          lastName: 'Wick',
          email: 'johnwick@example.com',
          isActive: true,
          createdAt: '2024-07-17T11:29:33.294Z',
          updatedAt: '2024-07-17T11:29:33.294Z',
        },
      ],
    },
  },
};

export const createUserResponse: IBaseResponseSample = {
  status: 201,
  description: 'Get all users',
  schema: {
    example: {
      id: 1,
      firstName: 'John',
      lastName: 'Wick',
      email: 'johnwick@example.com',
      isActive: true,
      createdAt: '2024-07-17T11:29:33.294Z',
      updatedAt: '2024-07-17T11:29:33.294Z',
    },
  },
};
