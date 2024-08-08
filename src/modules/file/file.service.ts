import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import {
  IAddUsersFromFileResponse,
  IMappedUsersFromCSV,
} from '@modules/user/interfaces/user.interface';
import { hasDuplicateRecords } from '@common/helpers/csv-validation';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { mapUserUploadCSVFields } from '@common/mappers/user.mapper';
import { JobTitleService } from '@modules/job-title/job-title.service';
import { UserService } from '@modules/user/user.service';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import { ClusterService } from '@modules/cluster/cluster.service';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { IJobTitleBase } from '@common/interfaces/job-title.interface';
import { IDepartmentByShortName } from '@common/interfaces/department.interface';
import { IDivisionByShortName } from '@common/interfaces/division.interface';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { findManagementUnitByShortName } from '@common/helpers/array.helper';
import { UserRoleService } from '@modules/user-role/user-role.service';

@Injectable()
export class FileService {
  constructor(
    private readonly userService: UserService,
    private readonly userRoleService: UserRoleService,
    private readonly jobTitleService: JobTitleService,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
    private readonly clusterService: ClusterService,
    private readonly sequelize: Sequelize,
  ) {}

  async prepareUsersToSave(
    mappedCSVUsersData: {
      mappedUsers: IMappedUsersFromCSV[];
      jobTitles: IJobTitleBase[];
      departmentsFromDb: IDepartmentByShortName[];
      divisionsFromDb: IDivisionByShortName[];
      clustersFromDb: IClusterByShortName[];
    },
    transaction: Transaction,
  ): Promise<void> {
    const {
      jobTitles,
      mappedUsers,
      departmentsFromDb,
      divisionsFromDb,
      clustersFromDb,
    } = mappedCSVUsersData;

    for (const userData of mappedUsers) {
      const {
        jobTitle: userJobTitle,
        employeeId,
        assignmentType,
        assignmentShortName,
        email,
        firstName,
        lastName,
        role,
      } = userData;

      const jobTitle = jobTitles.find((jt) => jt.fullName === userJobTitle);

      switch (assignmentType) {
        case EUserAssignment.DEPARTMENT:
          const department = findManagementUnitByShortName(
            departmentsFromDb,
            assignmentShortName,
          );
          const newDepartmentUser = await this.userService.addNewUser(
            {
              email,
              jobTitleId: jobTitle.id,
              firstName,
              lastName,
              employeeId,
              isActive: true,
            },
            transaction,
          );

          await this.userRoleService.storeUserRole(
            newDepartmentUser.id,
            role,
            department.id,
            assignmentType,
            transaction,
          );
          break;
        case EUserAssignment.DIVISION:
          const division = findManagementUnitByShortName(
            divisionsFromDb,
            assignmentShortName,
          );

          const newDivisionUser = await this.userService.addNewUser(
            {
              email,
              jobTitleId: jobTitle.id,
              firstName,
              lastName,
              employeeId,
              isActive: true,
            },
            transaction,
          );

          await this.userRoleService.storeUserRole(
            newDivisionUser.id,
            role,
            division.id,
            assignmentType,
            transaction,
          );
          break;
        case EUserAssignment.CLUSTER:
          const cluster = findManagementUnitByShortName(
            clustersFromDb,
            assignmentShortName,
          );

          const newClusterUser = await this.userService.addNewUser(
            {
              email,
              jobTitleId: jobTitle.id,
              firstName,
              lastName,
              employeeId,
              isActive: true,
            },
            transaction,
          );

          await this.userRoleService.storeUserRole(
            newClusterUser.id,
            role,
            cluster.id,
            assignmentType,
            transaction,
          );

          break;
        default:
          break;
      }
    }
  }

  async processFile(
    file: Express.Multer.File,
  ): Promise<IAddUsersFromFileResponse> {
    const transaction = await this.sequelize.transaction();

    try {
      const records = parse(file.buffer, {
        columns: true,
        skip_empty_lines: true,
      });
      const departmentsFromDb: IDepartmentByShortName[] = [];
      const divisionsFromDb: IDivisionByShortName[] = [];
      const clustersFromDb: IClusterByShortName[] = [];

      const usersData = mapUserUploadCSVFields(records);
      const { emails, mappedUsers, employeeIds, assignments, jobTitles } =
        usersData;

      const duplicateEmailsInCsv = hasDuplicateRecords(emails);
      if (duplicateEmailsInCsv) {
        throw new BadRequestException(
          CONTENT_ERROR_VOCABULARY.DUPLICATE_EMAIL_IN_USERS_CSV,
        );
      }

      const duplicateEmployeeIdsInCsv = hasDuplicateRecords(employeeIds);
      if (duplicateEmployeeIdsInCsv) {
        throw new BadRequestException(
          CONTENT_ERROR_VOCABULARY.DUPLICATE_EMPLOYEE_ID_IN_USERS_CSV,
        );
      }

      const jobTitlesFromDb =
        await this.jobTitleService.findAllByFullName(jobTitles);
      const uniqueJobTitles = Array.from(new Set(jobTitles));

      if (jobTitlesFromDb.length < uniqueJobTitles.length) {
        const wrongJobTitles = this.jobTitleService.getMissedJobTittles(
          uniqueJobTitles,
          jobTitlesFromDb,
        );

        return {
          success: false,
          duplicateEmails: [],
          usersAdded: 0,
          wrongJobTitles,
        };
      }

      const existUsersByEmail = await this.userService.findAllByEmails(emails);
      if (existUsersByEmail.length) {
        const existUsersEmails = existUsersByEmail.map(
          (existUser: { email: string }) => existUser.email,
        );

        return {
          success: false,
          duplicateEmails: existUsersEmails,
          usersAdded: 0,
          wrongJobTitles: [],
        };
      }

      const existUsersByEmployeeId =
        await this.userService.findAllByEmployeeId(employeeIds);
      if (existUsersByEmployeeId.length) {
        const existUsersEmployeeIds = existUsersByEmployeeId.map(
          (existUser: { employeeId: string }) => existUser.employeeId,
        );

        return {
          success: false,
          duplicateEmployeeIds: existUsersEmployeeIds,
          usersAdded: 0,
          wrongJobTitles: [],
        };
      }

      if (assignments[EUserAssignment.DEPARTMENT].length) {
        const departmentShortNames = Array.from(
          new Set(assignments[EUserAssignment.DEPARTMENT]),
        );

        const departments =
          await this.departmentService.findByShortNamesArr(
            departmentShortNames,
          );

        if (departments.length < departmentShortNames.length) {
          throw new NotFoundException(
            DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
          );
        }

        departmentsFromDb.push(...departments);
      }

      if (assignments[EUserAssignment.DIVISION].length) {
        const divisionShortNames = Array.from(
          new Set(assignments[EUserAssignment.DIVISION]),
        );

        const divisions =
          await this.divisionService.findByShortNamesArr(divisionShortNames);

        if (divisions.length < divisionShortNames.length) {
          throw new NotFoundException(
            DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
          );
        }

        divisionsFromDb.push(...divisions);
      }

      if (assignments[EUserAssignment.CLUSTER].length) {
        const clusterShortNames = Array.from(
          new Set(assignments[EUserAssignment.CLUSTER]),
        );

        const clusters =
          await this.clusterService.findByShortNamesArr(clusterShortNames);

        if (clusters.length < clusterShortNames.length) {
          throw new NotFoundException(
            CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND,
          );
        }

        clustersFromDb.push(...clusters);
      }

      await this.prepareUsersToSave(
        {
          mappedUsers,
          jobTitles: jobTitlesFromDb,
          departmentsFromDb,
          divisionsFromDb,
          clustersFromDb,
        },
        transaction,
      );

      await transaction.commit();
      return {
        success: true,
        duplicateEmails: [],
        duplicateEmployeeIds: [],
        wrongJobTitles: [],
        usersAdded: records.length,
      };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }
}
