import {
  IMappedUsersFromCSV,
  IUploadUserFromCSV,
} from '@modules/user/interfaces/user.interface';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ERole, EUserRoleCsv } from '@modules/user-role/enums/role.enum';
import { BadRequestException } from '@nestjs/common';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { ROLE_ERROR_VOCABULARY } from '@common/error-vocabularies/role.error.vocabulary';
import { mapUserRoleFromCSV } from '@common/mappers/role.mapper';
import { IMappedAssignments } from '@common/interfaces/role-assingment.interface';

export const mapUserUploadCSVFields = (
  users: IUploadUserFromCSV[],
): {
  emails: string[];
  mappedUsers: IMappedUsersFromCSV[];
  employeeIds: string[];
  jobTitles: string[];
  assignments: IMappedAssignments;
} => {
  const mappedUsers: IMappedUsersFromCSV[] = [];
  const employeeIds: string[] = [];
  const emails: string[] = [];
  const jobTitles: string[] = [];
  const assignments: IMappedAssignments = {
    [EUserAssignment.CLUSTER]: [],
    [EUserAssignment.DEPARTMENT]: [],
    [EUserAssignment.DIVISION]: [],
    [EUserAssignment.SUBSIDIARY]: [],
  };

  for (let i = 0; i < users.length; i++) {
    const email: string = users[i].Email;
    const employeeId: string = users[i]['Employee ID'];
    const jobTitle: string = users[i]['Job Title'];
    const assignmentShortName: string = users[i]['Short Name'];
    const assignment: EUserAssignment =
      EUserAssignment[users[i].Assignment.toUpperCase()];
    const role: EUserRoleCsv | ERole.STANDARD_USER = users[i].Role?.length
      ? users[i].Role
      : ERole.STANDARD_USER;
    const mappedRole = mapUserRoleFromCSV(role);

    if (!assignment) {
      throw new BadRequestException(
        USER_ERROR_VOCABULARY.WRONG_ASSIGNMENT_TYPE,
      );
    }

    switch (assignment) {
      case EUserAssignment.DEPARTMENT:
        if (
          ![
            EUserRoleCsv.PLATFORM_ADMINISTRATOR,
            EUserRoleCsv.DEPARTMENT_ADMINISTRATOR,
            ERole.STANDARD_USER,
          ].includes(role)
        ) {
          throw new BadRequestException(
            ROLE_ERROR_VOCABULARY.WRONG_ROLE_ASSIGNMENT_COMBINATION,
          );
        }

        assignments[EUserAssignment.DEPARTMENT].push(assignmentShortName);
        break;
      case EUserAssignment.DIVISION:
        if (
          ![
            EUserRoleCsv.PLATFORM_ADMINISTRATOR,
            EUserRoleCsv.DIVISION_ADMINISTRATOR,
            ERole.STANDARD_USER,
          ].includes(role)
        ) {
          throw new BadRequestException(
            ROLE_ERROR_VOCABULARY.WRONG_ROLE_ASSIGNMENT_COMBINATION,
          );
        }

        assignments[EUserAssignment.DIVISION].push(assignmentShortName);
        break;
      case EUserAssignment.CLUSTER:
        if (
          ![EUserRoleCsv.PLATFORM_ADMINISTRATOR, ERole.STANDARD_USER].includes(
            role,
          )
        ) {
          throw new BadRequestException(
            ROLE_ERROR_VOCABULARY.WRONG_ROLE_ASSIGNMENT_COMBINATION,
          );
        }

        assignments[EUserAssignment.CLUSTER].push(assignmentShortName);
        break;
      case EUserAssignment.SUBSIDIARY:
        if (
          ![
            EUserRoleCsv.PLATFORM_ADMINISTRATOR,
            EUserRoleCsv.SUBSIDIARY_ADMINISTRATOR,
            ERole.STANDARD_USER,
          ].includes(role)
        ) {
          throw new BadRequestException(
            ROLE_ERROR_VOCABULARY.WRONG_ROLE_ASSIGNMENT_COMBINATION,
          );
        }

        assignments[EUserAssignment.SUBSIDIARY].push(assignmentShortName);
        break;
      default:
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.WRONG_ASSIGNMENT_TYPE,
        );
    }

    emails.push(email);
    jobTitles.push(jobTitle);
    employeeIds.push(employeeId);

    mappedUsers.push({
      jobTitle,
      employeeId,
      assignmentType: assignment,
      assignmentShortName,
      email,
      role: mappedRole,
      firstName: users[i]['First Name'],
      lastName: users[i]['Last Name'],
    });
  }

  return {
    emails,
    mappedUsers,
    employeeIds,
    jobTitles,
    assignments,
  };
};
