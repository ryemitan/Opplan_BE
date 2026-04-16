import { IErrorVocabulary } from '@common/interfaces/error.interface';
import { ERole } from '@modules/user-role/enums/role.enum';

export const USER_ERROR_VOCABULARY = {
  USER_NOT_FOUND: {
    error_code: 8,
    message: 'User not found',
  },
  EMAIL_ALREADY_EXISTS: {
    error_code: 21,
    message: 'User with such email already exists',
  },
  EMPLOYEE_ID_ALREADY_EXISTS: {
    error_code: 20,
    message: 'User with such employee ID already exists',
  },
  ASSIGMENT_CLUSTER_CAN_HAVE_ONLY_SPECIFIED_ROLES: {
    error_code: 29,
    message: `Assigment cluster can have only ${ERole.PLATFORM_ADMINISTRATOR} role`,
  },
  ASSIGMENT_DEPARTMENT_CAN_HAVE_ONLY_SPECIFIED_ROLES: {
    error_code: 30,
    message: `Assigment department can have only ${ERole.PLATFORM_ADMINISTRATOR}, ${ERole.DEPARTMENT_ADMINISTRATOR} roles`,
  },
  ASSIGMENT_DIVISION_CAN_HAVE_ONLY_SPECIFIED_ROLES: {
    error_code: 31,
    message: `Assigment division can have only ${ERole.PLATFORM_ADMINISTRATOR}, ${ERole.DIVISION_ADMINISTRATOR} roles`,
  },
  ASSIGMENT_SUBSIDIARY_CAN_HAVE_ONLY_SPECIFIED_ROLES: {
    error_code: 160,
    message: `Assignment subsidiary can have only ${ERole.PLATFORM_ADMINISTRATOR}, ${ERole.SUBSIDIARY_ADMINISTRATOR} roles`,
  },
  WRONG_ASSIGNMENT_TYPE: {
    error_code: 40,
    message: 'Wrong assignment type',
  },
  USER_CANNOT_UPDATE_HIMSELF: {
    error_code: 65,
    message: 'User cannot update his own account',
  },
  USER_CANNOT_DEACTIVATE_HIMSELF: {
    error_code: 66,
    message: 'User cannot deactivate his own account',
  },
  USER_DOES_NOT_EXIST_IN_SYSTEM_OR_INACTIVE: {
    error_code: 69,
    message:
      'User is deactivated or does not exist in system, please contact administrator',
  },
  CRR_ADMINISTRATOR_MUST_HAVE_PLATFORM_ADMINISTRATOR_ROLE: {
    error_code: 148,
    message: 'CRR administrator must have platform administrator role',
  },
  USER_LOGGED_IN_ELSEWHERE: {
    error_code: 169,
    message:
      'Your session has expired because you signed in from another device.',
  },
} as const satisfies IErrorVocabulary;
