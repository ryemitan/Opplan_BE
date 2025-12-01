import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ICreateUserResponse } from '@modules/user/interfaces/create-user-response.interface';
import { HttpStatus } from '@nestjs/common';
import { divisionWithDepartments } from '@common/response-samples/division.response';
import { departmentBaseWithoutJoins } from '@common/response-samples/department.response';
import { TUserBase } from '@common/types/user.types';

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

export const userBaseResponse: ICreateUserResponse = {
  ...userBaseWithoutJoins,
  roles: [
    {
      role: ERole.DEPARTMENT_ADMINISTRATOR,
      assignment: EUserAssignment.DEPARTMENT,
      assignmentId: 1,
    },
  ],
};

export const getUsersResponse: IBaseResponseSample = {
  status: 201,
  description: 'Get all users',
  schema: {
    example: {
      count: 1,
      rows: [
        {
          designation: 'ceo-mac',
          assignment: {
            id: 1,
            type: 'department',
            shortName: 'mac',
          },
          jobTitle: {
            id: 1,
            shortName: 'CEO',
            fullName: 'Chief Executive Officer',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          ...userBaseResponse,
        },
      ],
    },
  },
};

export const getManPowerResponse: IBaseResponseSample = {
  status: 200,
  description: 'Get man power',
  schema: {
    example: {
      count: 1,
      rows: [
        {
          firstName: 'John',
          lastName: 'Wick',
          jobTitle: {
            id: 1,
            shortName: 'CEO',
            fullName: 'Chief Executive Officer',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      ],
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
  schema: {
    example: userBaseWithoutJoins,
  },
};

export const userGetMeResponse: IBaseResponseSample = {
  status: 200,
  description: 'Get all users',
  schema: {
    example: {
      id: 4,
      firstName: 'John',
      lastName: 'Wick',
      email: 'johnwick@example.com',
      employeeId: 'b391cb9f-7cf1-4761-a185-7eb205f1b1f9',
      jobTitleId: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      roles: [
        {
          id: 1,
          userId: 4,
          role: ERole.STANDARD_USER,
          createdAt: new Date(),
          updatedAt: new Date(),
          roleAssignments: [
            {
              id: 1,
              roleId: 1,
              entityId: 5,
              entityType: EUserAssignment.CLUSTER,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
            {
              id: 2,
              roleId: 2,
              entityId: 3,
              entityType: EUserAssignment.DIVISION,
              createdAt: new Date(),
              updatedAt: new Date(),
              division: divisionWithDepartments,
            },
            {
              id: 3,
              roleId: 3,
              entityId: 4,
              entityType: EUserAssignment.DEPARTMENT,
              createdAt: new Date(),
              updatedAt: new Date(),
              department: departmentBaseWithoutJoins,
            },
          ],
        },
      ],
    },
  },
};

export const userBaseMinimal: TUserBase = {
  id: 1,
  email: 'example@example.com',
  firstName: 'test',
  lastName: 'test',
};
