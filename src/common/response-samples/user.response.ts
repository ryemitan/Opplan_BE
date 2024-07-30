import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { HttpStatus } from '@nestjs/common';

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

export const userBaseWithoutJoins = {
  id: 1,
  firstName: 'test',
  lastName: 'test',
  email: 'test@gmail.com',
  employeeId: 'string',
  assignment: EUserAssignment.DEPARTMENT,
  jobTitleId: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const userBaseResponse: Partial<User> = {
  ...userBaseWithoutJoins,
  roles: [
    {
      id: 1,
      userId: 1,
      role: ERole.DEPARTMENT_ADMINISTRATOR,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as UserRole,
  ],
};

export const getUsersResponse: IBaseResponseSample = {
  status: 201,
  description: 'Get all users',
  schema: {
    example: {
      count: 1,
      rows: [userBaseResponse],
    },
  },
};

export const createUserResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create a users',
  schema: {
    example: userBaseResponse,
  },
};

export const userEmailExists: IBaseResponseSample = {
  status: 400,
  description: 'User with such an email already exists',
  schema: {
    example: {
      error_code: USER_ERROR_VOCABULARY.EMAIL_ALREADY_EXISTS.error_code,
      message: USER_ERROR_VOCABULARY.EMAIL_ALREADY_EXISTS.message,
    },
  },
};

export const userEmployeeIdExists: IBaseResponseSample = {
  status: 400,
  description: 'User with such an employee ID already exists',
  schema: {
    example: {
      error_code: USER_ERROR_VOCABULARY.EMPLOYEE_ID_ALREADY_EXISTS.error_code,
      message: USER_ERROR_VOCABULARY.EMPLOYEE_ID_ALREADY_EXISTS.message,
    },
  },
};

export const updateUserResponse: IBaseResponseSample = {
  status: 201,
  description: 'Update user',
  schema: {
    example: userBaseResponse,
  },
};

export const deleteUserResponse: IBaseResponseSample = {
  status: 201,
  description: 'Delete user',
};
