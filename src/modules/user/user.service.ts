import { Cluster } from '@common/database/models/cluster.model';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { JobTitle } from '@common/database/models/job-title.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { JOB_TITLE_ERROR_VOCABULARY } from '@common/error-vocabularies/job-title.error.vocabulary';
import { ERole } from '@modules/user-role/enums/role.enum';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { UpdateUserDto } from '@modules/user/dto/update-user.dto';
import { ICreateUserResponse } from '@modules/user/interfaces/create-user-response.interface';
import {
  BadRequestException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ICreateUserRequest } from '@modules/user/interfaces/user.interface';
import { UserRepository } from '@modules/user/user.repository';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { GetUserDto } from '@modules/user/dto/get-user.dto';
import { Sequelize } from 'sequelize-typescript';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IAddRoleToUser } from '@modules/user-role/interfaces/add-role-to-user.interface';
import { TClusterResponse } from '@common/types/cluster.types';
import { TChangeRoleAssignmentRequest } from '@common/types/common.types';
import { TDivisionResponse } from '@common/types/division.types';
import { TDepartmentResponse } from '@common/types/department.types';
import {
  IUserByEmail,
  IUserByEmployeeId,
  IUserToSave,
} from '@common/interfaces/user.interface';
import { EResponsibleEntityType } from '@common/enums/activity-type.enum';
import { IUserRoleAssignment } from '@common/interfaces/role-assingment.interface';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { TUserBase } from '@common/types/user.types';
import { TSubsidiaryResponse } from '@common/types/subsidiary.types';
import { SUBSIDIARY_ERROR_VOCABULARY } from '@common/error-vocabularies/subsidiary.error.vocabulary';
import { Subsidiary } from '@common/database/models/subsidiary.model';
import type { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { OPERATION_PLAN_SERVICE_TOKEN } from '@modules/operation-plan/const/operation-plan-service.token';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import {
  buildUserAssignmentMetadata as buildUserAssignmentMetadataFromUser,
  buildUserAuditSnapshotPayload,
  diffUserRolesDisplay,
  formatUserAssignmentDisplay,
  getDistinctActorRolesFromUser,
  getMainRoleAssignment,
  getManagedRolesForMainAssignment,
} from '@modules/audit-log/helpers/user-audit-context.helper';
import { mergeAuditChanges } from '@modules/audit-log/helpers/audit-log-snapshot-diff.helper';
import {
  IAuditLogChange,
  IAuditLogMetadata,
} from '@modules/audit-log/interfaces/seq.interface';

@Injectable()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly userRoleService: UserRoleService,
    private readonly sequelize: Sequelize,
    @InjectModel(JobTitle) private readonly jobTitleModel: typeof JobTitle,
    @InjectModel(Cluster) private readonly clusterModel: typeof Cluster,
    @InjectModel(Division) private readonly divisionModel: typeof Division,
    @InjectModel(Department)
    private readonly departmentModel: typeof Department,
    @InjectModel(Subsidiary)
    private readonly subsidiaryModel: typeof Subsidiary,
    private readonly moduleRef: ModuleRef,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
  ) {}

  private buildAuditActor(user: {
    id?: number;
    firstName?: string;
    lastName?: string;
    email?: string;
  }) {
    return {
      id: user.id ?? 0,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
    };
  }

  private async resolveAssignmentShortName(
    assignment: EUserAssignment | undefined,
    assignmentId: number | undefined,
  ): Promise<string | undefined> {
    if (!assignment || assignmentId == null) {
      return undefined;
    }
    switch (assignment) {
      case EUserAssignment.CLUSTER: {
        const row = await this.clusterModel.findByPk(assignmentId, {
          attributes: ['shortName'],
        });
        return row?.shortName;
      }
      case EUserAssignment.DIVISION: {
        const row = await this.divisionModel.findByPk(assignmentId, {
          attributes: ['shortName'],
        });
        return row?.shortName;
      }
      case EUserAssignment.DEPARTMENT: {
        const row = await this.departmentModel.findByPk(assignmentId, {
          attributes: ['shortName'],
        });
        return row?.shortName;
      }
      case EUserAssignment.SUBSIDIARY: {
        const row = await this.subsidiaryModel.findByPk(assignmentId, {
          attributes: ['shortName'],
        });
        return row?.shortName;
      }
      default:
        return undefined;
    }
  }

  private buildUserAuditMetadata(
    target: User | ICreateUserResponse,
  ): IAuditLogMetadata {
    const roles = target.roles;
    if (
      Array.isArray(roles) &&
      roles.length > 0 &&
      'roleAssignments' in (roles[0] as object)
    ) {
      return buildUserAssignmentMetadataFromUser(target as User);
    }
    return {};
  }

  private async buildAuditSnapshotForUser(user: User) {
    const jobTitle =
      user.jobTitle ??
      (user.jobTitleId
        ? await this.jobTitleModel.findByPk(user.jobTitleId, {
            attributes: ['shortName', 'fullName'],
          })
        : null);
    const main = getMainRoleAssignment(user);
    const roleNames = getDistinctActorRolesFromUser(user);
    const assignmentEntityShortName = await this.resolveAssignmentShortName(
      main?.entityType as EUserAssignment | undefined,
      main?.entityId,
    );
    return buildUserAuditSnapshotPayload({
      employeeId: user.employeeId,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      jobTitleId: user.jobTitleId,
      jobTitleShortName: jobTitle?.shortName,
      jobTitleFullName: jobTitle?.fullName,
      assignmentEntityShortName,
      roles: roleNames,
      assignment: main?.entityType,
      assignmentId: main?.entityId,
    });
  }

  /**
   * Lazily resolves OperationPlanService via ModuleRef instead of injecting
   * it through the constructor.
   */
  private getOperationPlanService(): OperationPlanService {
    if (!this.cachedOperationPlanService) {
      this.cachedOperationPlanService =
        this.moduleRef.get<OperationPlanService>(OPERATION_PLAN_SERVICE_TOKEN, {
          strict: false,
        });
    }
    return this.cachedOperationPlanService;
  }

  private cachedOperationPlanService: OperationPlanService | null = null;

  async create(
    createUserDto: ICreateUserRequest,
    sessionUser?: User,
  ): Promise<ICreateUserResponse> {
    const emailExists = await this.userRepository.existsByEmail(
      createUserDto.email,
    );
    if (emailExists) {
      throw new BadRequestException(USER_ERROR_VOCABULARY.EMAIL_ALREADY_EXISTS);
    }

    const employeeIdExists = await this.userRepository.findOneByEmployeeId(
      createUserDto.employeeId,
    );
    if (employeeIdExists) {
      throw new BadRequestException(
        USER_ERROR_VOCABULARY.EMPLOYEE_ID_ALREADY_EXISTS,
      );
    }
    await this.checkAssignmentExisting(
      createUserDto.assignment,
      createUserDto.assignmentId,
    );

    const transaction = await this.sequelize.transaction();
    try {
      const roles = [ERole.STANDARD_USER, ...createUserDto.roles];
      this.userRoleService.validateRoles(roles, createUserDto.assignment);
      const user = await this.userRepository.create(createUserDto, transaction);
      const userRoles = roles.map((role) => ({
        userId: user.id,
        role,
      }));
      const userObject = user.toJSON();
      userObject.roles = await this.userRoleService.addRolesToUser(
        userRoles,
        createUserDto.assignment,
        createUserDto.assignmentId,
        transaction,
      );

      await transaction.commit();

      if (sessionUser) {
        const metadata =
          createUserDto.assignment === EUserAssignment.DIVISION
            ? { divisionId: createUserDto.assignmentId }
            : createUserDto.assignment === EUserAssignment.DEPARTMENT
              ? { departmentId: createUserDto.assignmentId }
              : createUserDto.assignment === EUserAssignment.SUBSIDIARY
                ? { subsidiaryId: createUserDto.assignmentId }
                : createUserDto.assignment === EUserAssignment.CLUSTER
                  ? { clusterId: createUserDto.assignmentId }
                  : {};

        const jobTitleRow = await this.jobTitleModel.findByPk(
          userObject.jobTitleId,
          { attributes: ['shortName', 'fullName'] },
        );
        const assignmentEntityShortName = await this.resolveAssignmentShortName(
          createUserDto.assignment,
          createUserDto.assignmentId,
        );

        this.auditLogService.logCreate({
          entityType: EAuditEntity.USER,
          entityId: userObject.id,
          entityName: `${userObject.firstName} ${userObject.lastName}`.trim(),
          actor: this.buildAuditActor(sessionUser),
          actorRoles: getDistinctActorRolesFromUser(sessionUser),
          metadata,
          snapshot: buildUserAuditSnapshotPayload({
            employeeId: userObject.employeeId,
            firstName: userObject.firstName,
            lastName: userObject.lastName,
            email: userObject.email,
            jobTitleId: userObject.jobTitleId,
            jobTitleShortName: jobTitleRow?.shortName,
            jobTitleFullName: jobTitleRow?.fullName,
            assignmentEntityShortName,
            roles,
            assignment: createUserDto.assignment,
            assignmentId: createUserDto.assignmentId,
          }),
        });
      }

      return userObject;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  // TODO add Redis caching
  sortAndPaginateUsers(
    users: User[],
    sortEntityType: EResponsibleEntityType,
    sortEntityId: number,
    page = 1,
    limit = 10,
  ) {
    const sortedUsers = users.sort((userA, userB) => {
      const hasTypeA = userA.roles.some((role) =>
        role.roleAssignments.some(
          (assign) => assign.entityType === sortEntityType.toLowerCase(),
        ),
      );

      const hasTypeB = userB.roles.some((role) =>
        role.roleAssignments.some(
          (assign) => assign.entityType === sortEntityType.toLowerCase(),
        ),
      );

      if (hasTypeA && !hasTypeB) return -1;
      if (!hasTypeA && hasTypeB) return 1;
      return 0;
    });

    const startIndex = (page - 1) * limit;
    return sortedUsers.slice(startIndex, startIndex + limit);
  }

  async findAll(data: GetUserDto) {
    const {
      sortEntityType,
      sortEntityId,
      page = 1,
      limit = 10,
      search,
      opPlanId,
      sortByFullName,
    } = data;

    // When filtering by OP-plan view access, resolve the plan's entity up-front
    // so we can decide per-user access without re-fetching it.
    let opPlanEntity: {
      entityType: EOperationPlanEntityType;
      entityId: number;
    } | null = null;
    if (opPlanId) {
      const opPlan = await this.getOperationPlanService().getOPById(
        opPlanId,
        false,
      );
      if (!opPlan) {
        throw new NotFoundException(
          OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
        );
      }
      opPlanEntity = {
        entityType: opPlan.entityType as EOperationPlanEntityType,
        entityId: opPlan.entityId,
      };
    }

    // Fetch all users from DB, without pagination or search
    const result = await this.userRepository.findAndCountAllUsers({
      ...data,
      search: undefined,
    });

    // Enrich users with computed fields
    const enrichedUsers = await Promise.all(
      result.rows.map(async (user) => {
        const reportingTo = await this.getReportingToField(user);
        const designation = this.getDesignationField(user);
        const roles = user.roles.map((role) => {
          const roleObject = role.toJSON() as UserRole;
          const { roleAssignments, ...rest } = roleObject;
          return rest;
        });
        const roleNames = roles.map((role) => role.role);
        return { user, reportingTo, designation, roleNames };
      }),
    );

    // Apply in-memory search filter
    const searchFilteredUsers = enrichedUsers
      .filter(({ user, reportingTo, designation, roleNames }) => {
        if (search) {
          const searchLower = search.trim().toLowerCase();
          if (data.searchByNameOnly) {
            const first = user.firstName?.toLowerCase() ?? '';
            const last = user.lastName?.toLowerCase() ?? '';
            return (
              first.includes(searchLower) ||
              last.includes(searchLower) ||
              `${first} ${last}`.includes(searchLower) ||
              `${last} ${first}`.includes(searchLower)
            );
          }
          return (
            user.firstName?.toLowerCase().includes(searchLower) ||
            user.lastName?.toLowerCase().includes(searchLower) ||
            user.email?.toLowerCase().includes(searchLower) ||
            user.employeeId?.toLowerCase().includes(searchLower) ||
            reportingTo?.toLowerCase().includes(searchLower) ||
            designation?.toLowerCase().includes(searchLower) ||
            roleNames.some((role) =>
              role.toLowerCase().replaceAll('_', ' ').includes(searchLower),
            )
          );
        }
        return true;
      })
      .map(({ user }) => user);

    const filteredRows = opPlanEntity
      ? await this.filterUsersWithOpPlanViewAccess(
          searchFilteredUsers,
          opPlanEntity,
        )
      : searchFilteredUsers;

    const total = filteredRows.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;

    // Sort and paginate.
    // `sortByFullName` is opt-in and takes precedence over the
    // assignment-based sort to keep the default behavior intact for
    // existing call sites.
    let sortedUsers: User[];
    if (sortByFullName) {
      sortedUsers = filteredRows
        .slice()
        .sort((a, b) => {
          const fullNameA = `${a.firstName ?? ''} ${a.lastName ?? ''}`.trim();
          const fullNameB = `${b.firstName ?? ''} ${b.lastName ?? ''}`.trim();
          return fullNameA.localeCompare(fullNameB, 'en', {
            sensitivity: 'base',
          });
        })
        .slice(startIndex, endIndex);
    } else if (sortEntityType || sortEntityId) {
      sortedUsers = this.sortAndPaginateUsers(
        filteredRows,
        sortEntityType,
        sortEntityId,
        page,
        limit,
      );
    } else {
      sortedUsers = filteredRows
        .slice()
        .sort((a, b) =>
          a.firstName.localeCompare(b.firstName, 'en', {
            sensitivity: 'base',
          }),
        )
        .slice(startIndex, endIndex);
    }

    // Final transformation
    const finalRows = await Promise.all(
      sortedUsers.map(async (user) => {
        const userObject = user.toJSON() as User;
        const roles = user.roles.map((role) => {
          const roleObject = role.toJSON() as UserRole;
          const { roleAssignments, ...rest } = roleObject;
          return rest;
        });

        let assignment: {
          id?: number;
          type?: EUserAssignment;
          shortName?: string;
        } = {};
        userObject.roles.forEach((el) => {
          const standardAssignment = el.roleAssignments.find(
            (roleAssignment) => roleAssignment.isMainAssignment,
          );

          if (standardAssignment) {
            switch (standardAssignment.entityType) {
              case EUserAssignment.CLUSTER:
                assignment = {
                  id: standardAssignment.entityId,
                  type: standardAssignment.entityType,
                  shortName: standardAssignment.cluster?.shortName,
                };
                break;
              case EUserAssignment.DIVISION:
                assignment = {
                  id: standardAssignment.entityId,
                  type: standardAssignment.entityType,
                  shortName: standardAssignment.division?.shortName,
                };
                break;
              case EUserAssignment.DEPARTMENT:
                assignment = {
                  id: standardAssignment.entityId,
                  type: standardAssignment.entityType,
                  shortName: standardAssignment.department?.shortName,
                };
                break;
              case EUserAssignment.SUBSIDIARY:
                assignment = {
                  id: standardAssignment.entityId,
                  type: standardAssignment.entityType,
                  shortName: standardAssignment.subsidiary?.shortName,
                };
            }
          }
        });

        delete userObject.roles;

        return {
          ...userObject,
          assignment,
          reportingTo: await this.getReportingToField(user),
          designation: this.getDesignationField(user),
          roles,
        };
      }),
    );

    return {
      count: total,
      rows: finalRows,
    };
  }

  /**
   * Returns the subset of `users` that have VIEW_OP_PLAN access to the OP
   * plan identified by `opPlanEntity`.
   *
   */
  private async filterUsersWithOpPlanViewAccess(
    users: User[],
    opPlanEntity: { entityType: EOperationPlanEntityType; entityId: number },
  ): Promise<User[]> {
    const operationPlanService = this.getOperationPlanService();
    const checks = await Promise.all(
      users.map(async (user) => {
        try {
          const permissions = await operationPlanService.getUserOPPermissions(
            user,
            EPermissionAction.VIEW_OP_PLAN,
          );

          let canView = false;
          switch (opPlanEntity.entityType) {
            case EOperationPlanEntityType.DEPARTMENT:
              canView = permissions.departmentIds.includes(
                opPlanEntity.entityId,
              );
              break;
            case EOperationPlanEntityType.DIVISION:
              canView = permissions.divisionIds.includes(opPlanEntity.entityId);
              break;
            case EOperationPlanEntityType.SUBSIDIARY:
              canView = permissions.subsidiaryIds.includes(
                opPlanEntity.entityId,
              );
              break;
          }

          return canView ? user : null;
        } catch {
          return null;
        }
      }),
    );

    return checks.filter((u): u is User => u !== null);
  }

  async getManPower(data: GetUserDto) {
    const users = await this.userRepository.findAndCountAllUsers({
      isActive: data.isActive,
      search: data.search,
      searchByNameOnly: data.searchByNameOnly,
    });
    const assigmentUsers = users.rows.filter((user) =>
      user.roles.some((role) =>
        role.roleAssignments.some(
          (assignment) =>
            assignment.entityId === data.sortEntityId &&
            assignment.entityType === data.sortEntityType.toLowerCase(),
        ),
      ),
    );
    const assigmentUsersIds = assigmentUsers.map((user) => user.id);
    const otherUsers = users.rows.filter(
      (user) => !assigmentUsersIds.includes(user.id),
    );
    const allUsers = [...assigmentUsers, ...otherUsers];
    const offset = (data.page - 1) * data.limit;
    const sortedUsers = allUsers.slice(offset, offset + data.limit);

    return {
      count: users.count,
      rows: sortedUsers.map((user) => ({
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        jobTitle: user.jobTitle,
      })),
    };
  }

  async update(sessionUser: User, id: number, data: UpdateUserDto) {
    if (sessionUser.id === id) {
      throw new BadRequestException(
        USER_ERROR_VOCABULARY.USER_CANNOT_UPDATE_HIMSELF,
      );
    }

    const user = await this.userRepository.findOne(id);
    const usersWithRoles =
      await this.userRepository.getUserWithAssignedRoles(id);
    const userForAudit = (usersWithRoles[0] as User | undefined) ?? user;

    if (data.email && data.email !== user.email) {
      const emailExists = await this.userRepository.findOneByEmail({
        email: data.email,
      });
      if (emailExists) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.EMAIL_ALREADY_EXISTS,
        );
      }
    }

    if (data.employeeId && data.employeeId !== user.employeeId) {
      const employeeIdExists = await this.userRepository.findOneByEmployeeId(
        data.employeeId,
      );
      if (employeeIdExists) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.EMPLOYEE_ID_ALREADY_EXISTS,
        );
      }
    }

    await this.checkAssignmentExisting(data.assignment, data.assignmentId);

    const mainBefore = getMainRoleAssignment(userForAudit);
    const assignmentShortNameBefore = await this.resolveAssignmentShortName(
      mainBefore?.entityType as EUserAssignment | undefined,
      mainBefore?.entityId,
    );
    const rolesBefore = getManagedRolesForMainAssignment(
      userForAudit,
      mainBefore,
    );

    if (data.jobTitleId) {
      const jobTitle = await this.jobTitleModel.findByPk(data.jobTitleId);
      if (!jobTitle) {
        throw new BadRequestException(
          JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_NOT_FOUND,
        );
      }
    }

    const transaction = await this.sequelize.transaction();
    try {
      const { roles, assignment, assignmentId, ...rest } = data;

      const rolesToAdd = [ERole.STANDARD_USER, ...roles];
      this.userRoleService.validateRoles(rolesToAdd, data.assignment);
      const userRoles = rolesToAdd.map((role) => ({
        userId: user.id,
        role,
      }));
      await this.userRoleService.removeUserRolesByUserId(user.id, transaction);
      const updatedUser = await this.userRepository.update(
        { ...rest },
        { where: { id }, transaction },
      );
      const createdRoles = await this.userRoleService.addRolesToUser(
        userRoles,
        data.assignment,
        data.assignmentId,
        transaction,
      );

      await transaction.commit();

      const before = {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        employeeId: user.employeeId,
        jobTitleId: user.jobTitleId,
      };
      const after = {
        firstName: updatedUser.firstName ?? before.firstName,
        lastName: updatedUser.lastName ?? before.lastName,
        email: updatedUser.email ?? before.email,
        employeeId: updatedUser.employeeId ?? before.employeeId,
        jobTitleId: updatedUser.jobTitleId ?? before.jobTitleId,
      };
      const scalarChanges = this.auditLogService.diffChanges(before, after, [
        'firstName',
        'lastName',
        'email',
        'employeeId',
        'jobTitleId',
      ]);

      const assignmentShortNameAfter = await this.resolveAssignmentShortName(
        assignment,
        assignmentId,
      );
      const assignmentBeforeDisplay = formatUserAssignmentDisplay(
        mainBefore?.entityType,
        assignmentShortNameBefore,
      );
      const assignmentAfterDisplay = formatUserAssignmentDisplay(
        assignment,
        assignmentShortNameAfter,
      );
      const extraChanges: IAuditLogChange[] = [];
      const assignmentChanged =
        mainBefore?.entityType !== assignment ||
        mainBefore?.entityId !== assignmentId;
      if (assignmentChanged) {
        extraChanges.push({
          field: 'Assignment',
          oldValue: assignmentBeforeDisplay || null,
          newValue: assignmentAfterDisplay || null,
        });
      }
      const rolesChange = diffUserRolesDisplay(rolesBefore, rolesToAdd);
      if (rolesChange) {
        extraChanges.push(rolesChange);
      }
      const changes = mergeAuditChanges(scalarChanges, extraChanges);

      const metadata =
        assignment === EUserAssignment.DIVISION
          ? { divisionId: assignmentId }
          : assignment === EUserAssignment.DEPARTMENT
            ? { departmentId: assignmentId }
            : assignment === EUserAssignment.SUBSIDIARY
              ? { subsidiaryId: assignmentId }
              : assignment === EUserAssignment.CLUSTER
                ? { clusterId: assignmentId }
                : {};

      this.auditLogService.logUpdate({
        entityType: EAuditEntity.USER,
        entityId: id,
        entityName: `${after.firstName} ${after.lastName}`.trim(),
        actor: this.buildAuditActor(sessionUser),
        actorRoles: getDistinctActorRolesFromUser(sessionUser),
        metadata,
        changes,
        snapshot: {
          employeeId: after.employeeId,
          fullName: `${after.firstName} ${after.lastName}`.trim(),
        },
      });

      return { ...updatedUser, roles: createdRoles };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  async deactivate(sessionUser: User, id: number) {
    if (sessionUser.id === id) {
      throw new BadRequestException(
        USER_ERROR_VOCABULARY.USER_CANNOT_UPDATE_HIMSELF,
      );
    }

    const rows = await this.userRepository.getUserWithAssignedRoles(id);
    let target = rows[0] as User | undefined;
    if (!target) {
      const fallback = await this.userRepository.findOne(id, undefined, [
        { model: JobTitle, as: 'jobTitle', required: false },
      ]);
      target = fallback ?? undefined;
    }

    const result = await this.userRepository.update(
      { isActive: false },
      { where: { id } },
    );

    if (target) {
      const snapshot = await this.buildAuditSnapshotForUser(target);
      this.auditLogService.logAction({
        actionType: EAuditAction.DEACTIVATE,
        entityType: EAuditEntity.USER,
        entityId: id,
        entityName: `${target.firstName} ${target.lastName}`.trim(),
        actor: this.buildAuditActor(sessionUser),
        actorRoles: getDistinctActorRolesFromUser(sessionUser),
        metadata: this.buildUserAuditMetadata(target),
        snapshot,
      });
    }

    return result;
  }

  async findAllByEmails(emails: string[]): Promise<IUserByEmail[]> {
    return this.userRepository.findAllByEmails(emails);
  }

  async findAllByIds(ids: number[]): Promise<User[]> {
    return this.userRepository.findAllByIds(ids);
  }

  async getBaseDataByIds(ids: number[]): Promise<TUserBase[]> {
    return this.userRepository.getBaseDataByIds(ids);
  }

  async getCommentAuthorFieldsByIds(
    ids: number[],
  ): Promise<
    { id: number; firstName: string; lastName: string; isActive: boolean }[]
  > {
    return this.userRepository.findCommentAuthorFieldsByIds(ids) as Promise<
      { id: number; firstName: string; lastName: string; isActive: boolean }[]
    >;
  }

  async findAllByEmployeeId(
    employeeIds: string[],
  ): Promise<IUserByEmployeeId[]> {
    return this.userRepository.findAllByEmployeeId(employeeIds);
  }

  async findById(
    id: number,
    throwError = false,
    transaction?: Transaction,
  ): Promise<User> {
    const user = await this.userRepository.findOne(id, transaction);

    if (!user && throwError) {
      throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
    }

    return user;
  }

  /**
   * User with role graph when available, else plain user (e.g. no role rows) for OP permission checks.
   */
  async findByIdWithRolesForOpPlanAccess(id: number): Promise<User | null> {
    const withRoles = await this.userRepository.getUserWithAssignedRoles(id);
    if (withRoles[0]) {
      return withRoles[0] as User;
    }
    return this.userRepository.findOne(id);
  }

  async checkIfAllUsersExistInDb(ids: number[]): Promise<void> {
    const users = await this.findAllByIds(ids);
    if (ids.length > users.length) {
      throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
    }
  }

  async addRolesAndAssignment(
    userIdsArray: number[],
    role: ERole,
    assignment: EUserAssignment,
    assignmentId: number,
    transaction?: Transaction,
  ) {
    if (!userIdsArray || !userIdsArray.length) {
      return;
    }

    const userRoles: IAddRoleToUser[] = userIdsArray.map((id) => {
      return {
        userId: id,
        role,
      };
    });

    await this.checkIfAllUsersExistInDb(userIdsArray);
    await this.userRoleService.addRolesToUser(
      userRoles,
      assignment,
      assignmentId,
      transaction,
    );
  }

  async removeOrAddRole(
    userIdsToAssign: number[],
    assignedUsers: User[],
    role: ERole,
    entityType: EUserAssignment,
    entityId: number,
    transaction?: Transaction,
  ) {
    const hasUsers = assignedUsers && assignedUsers.length > 0;

    if (userIdsToAssign && userIdsToAssign.length) {
      const currentIds = assignedUsers
        ? assignedUsers.map((user: User) => user.id)
        : [];
      const setsAreEqual =
        userIdsToAssign.length === currentIds.length &&
        userIdsToAssign.every((id) => currentIds.includes(id));

      if (!setsAreEqual) {
        if (hasUsers) {
          await this.userRoleService.removeRoleAssignment(
            entityId,
            entityType,
            role,
            transaction,
          );
        }

        await this.addRolesAndAssignment(
          userIdsToAssign,
          role,
          entityType,
          entityId,
          transaction,
        );
      }
    }

    if (!userIdsToAssign || !userIdsToAssign.length) {
      if (hasUsers) {
        await this.userRoleService.removeRoleAssignment(
          entityId,
          entityType,
          role,
          transaction,
        );
      }
    }
  }

  async changeRolesAssignment({
    roles,
    entity,
    entityType,
    transaction,
  }: TChangeRoleAssignmentRequest) {
    switch (entityType) {
      case EUserAssignment.CLUSTER:
        const {
          executive,
          delegatedAuthority,
          officeManager,
          specialAssistant,
          personalAssistant,
        } = roles[entityType];

        const userIds = Array.from(
          new Set(
            [
              ...(delegatedAuthority ?? []),
              ...(specialAssistant ?? []),
              ...(officeManager ?? []),
              ...(personalAssistant ?? []),
              ...(executive !== null ? [executive] : []),
            ].filter((id) => id),
          ),
        );

        if (userIds.length) {
          await this.checkIfAllUsersExistInDb(userIds);
        }
        const clusterBeforeUpdate = entity as TClusterResponse;

        await this.removeOrAddRole(
          executive ? [executive] : [],
          clusterBeforeUpdate.executive ? [clusterBeforeUpdate.executive] : [],
          ERole.EXECUTIVE,
          entityType,
          clusterBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          delegatedAuthority,
          clusterBeforeUpdate.delegatedAuthority,
          ERole.DELEGATED_AUTHORITY,
          entityType,
          clusterBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          specialAssistant,
          clusterBeforeUpdate.specialAssistant,
          ERole.SPECIAL_ASSISTANT,
          entityType,
          clusterBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          personalAssistant,
          clusterBeforeUpdate.personalAssistant,
          ERole.PERSONAL_ASSISTANT,
          entityType,
          clusterBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          officeManager,
          clusterBeforeUpdate.officeManager,
          ERole.OFFICE_MANAGER,
          entityType,
          clusterBeforeUpdate.id,
          transaction,
        );

        break;
      case EUserAssignment.DIVISION:
        const divisionPersonalAssistant = roles.division.personalAssistant;
        const divisionOfficeManager = roles.division.officeManager;
        const managingDirectorId = roles.division.managingDirectorId;

        const divisionUserIds = Array.from(
          new Set(
            [
              ...(divisionPersonalAssistant ?? []),
              ...(divisionOfficeManager ?? []),
              ...(managingDirectorId !== null ? [managingDirectorId] : []),
            ].filter((id) => id),
          ),
        );

        if (divisionUserIds.length) {
          await this.checkIfAllUsersExistInDb(divisionUserIds);
        }
        const divisionBeforeUpdate = entity as TDivisionResponse;

        await this.removeOrAddRole(
          managingDirectorId ? [managingDirectorId] : [],
          divisionBeforeUpdate.managingDirector
            ? [divisionBeforeUpdate.managingDirector]
            : [],
          ERole.MANAGING_DIRECTOR,
          entityType,
          divisionBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          divisionPersonalAssistant,
          divisionBeforeUpdate.personalAssistant,
          ERole.PERSONAL_ASSISTANT,
          entityType,
          divisionBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          divisionOfficeManager,
          divisionBeforeUpdate.officeManager,
          ERole.OFFICE_MANAGER,
          entityType,
          divisionBeforeUpdate.id,
          transaction,
        );

        break;
      case EUserAssignment.DEPARTMENT:
        const {
          personalAssistant: departmentPersonalAssistant,
          officeManager: departmentOfficeManager,
          headOfDepartmentOrManagementUnitId,
        } = roles[entityType];

        const departmentUserIds = Array.from(
          new Set(
            [
              ...(departmentPersonalAssistant ?? []),
              ...(departmentOfficeManager ?? []),
              ...(headOfDepartmentOrManagementUnitId !== null
                ? [headOfDepartmentOrManagementUnitId]
                : []),
            ].filter((id) => id),
          ),
        );

        if (departmentUserIds.length) {
          await this.checkIfAllUsersExistInDb(departmentUserIds);
        }
        const departmentBeforeUpdate = entity as TDepartmentResponse;

        await this.removeOrAddRole(
          headOfDepartmentOrManagementUnitId
            ? [headOfDepartmentOrManagementUnitId]
            : [],
          departmentBeforeUpdate.headOfDepartmentOrManagementUnit
            ? [departmentBeforeUpdate.headOfDepartmentOrManagementUnit]
            : [],
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          entityType,
          departmentBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          departmentPersonalAssistant,
          departmentBeforeUpdate.personalAssistant,
          ERole.PERSONAL_ASSISTANT,
          entityType,
          departmentBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          departmentOfficeManager,
          departmentBeforeUpdate.officeManager,
          ERole.OFFICE_MANAGER,
          entityType,
          departmentBeforeUpdate.id,
          transaction,
        );

        break;
      case EUserAssignment.SUBSIDIARY:
        const subsidiaryPersonalAssistant = roles.subsidiary.personalAssistant;
        const subsidiaryOfficeManager = roles.subsidiary.officeManager;
        const subsidiaryCeoId = roles.subsidiary.subsidiaryCeoId;

        const subsidiaryUserIds = Array.from(
          new Set(
            [
              ...(subsidiaryPersonalAssistant ?? []),
              ...(subsidiaryOfficeManager ?? []),
              ...(subsidiaryCeoId !== null ? [subsidiaryCeoId] : []),
            ].filter((id) => id),
          ),
        );

        if (subsidiaryUserIds.length) {
          await this.checkIfAllUsersExistInDb(subsidiaryUserIds);
        }
        const subsidiaryBeforeUpdate = entity as TSubsidiaryResponse;

        await this.removeOrAddRole(
          subsidiaryCeoId ? [subsidiaryCeoId] : [],
          subsidiaryBeforeUpdate.subsidiaryCeo
            ? [subsidiaryBeforeUpdate.subsidiaryCeo]
            : [],
          ERole.SUBSIDIARY_CEO,
          entityType,
          subsidiaryBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          subsidiaryPersonalAssistant,
          subsidiaryBeforeUpdate.personalAssistant,
          ERole.PERSONAL_ASSISTANT,
          entityType,
          subsidiaryBeforeUpdate.id,
          transaction,
        );

        await this.removeOrAddRole(
          subsidiaryOfficeManager,
          subsidiaryBeforeUpdate.officeManager,
          ERole.OFFICE_MANAGER,
          entityType,
          subsidiaryBeforeUpdate.id,
          transaction,
        );

        break;
      default:
        break;
    }
  }

  async getUserWithNestedAssignments(userId: number) {
    const users = await this.userRepository.getUserWithAssignedRoles(userId);
    return users.map((user) => ({
      ...user.toJSON(),
      designation: this.getDesignationField(user, ' - '),
    }));
  }

  async getTierShortNameForAssignment(userId: number): Promise<string[][]> {
    return this.userRepository.findTierShortNameByAssignment(userId);
  }

  private getDesignationField(user: User, separator = '-') {
    let mainAssigment: RoleAssignment;
    user.roles.forEach((role) => {
      role.roleAssignments.forEach((roleAssignment) => {
        if (roleAssignment.isMainAssignment) {
          mainAssigment = roleAssignment;
        }
      });
    });

    if (!mainAssigment) {
      return '';
    }

    let designation = '';
    switch (mainAssigment?.entityType) {
      case EUserAssignment.CLUSTER:
        designation = `${user.jobTitle?.shortName}${separator}${mainAssigment?.cluster?.shortName || ''}`;
        break;
      case EUserAssignment.DIVISION:
        designation = `${user.jobTitle?.shortName}${separator}${mainAssigment?.division?.shortName || ''}`;
        break;
      case EUserAssignment.DEPARTMENT:
        designation = `${user.jobTitle?.shortName}${separator}${mainAssigment?.department?.shortName || ''}`;
        break;
      case EUserAssignment.SUBSIDIARY:
        designation = `${user.jobTitle?.shortName}${separator}${mainAssigment?.subsidiary?.shortName || ''}`;
        break;
    }

    return designation;
  }

  private async getReportingToField(user: User, transaction?: Transaction) {
    let mainAssigment: RoleAssignment;
    user.roles.forEach((role) => {
      role.roleAssignments.forEach((roleAssignment) => {
        if (roleAssignment.isMainAssignment) {
          mainAssigment = roleAssignment;
        }
      });
    });

    if (!mainAssigment) {
      return '';
    }

    switch (mainAssigment.entityType) {
      case EUserAssignment.CLUSTER:
        const executive = await this.userRepository.getUserByRoleAndAssignment(
          mainAssigment.entityId,
          mainAssigment.entityType,
          ERole.EXECUTIVE,
          transaction,
        );
        return executive ? `${executive.firstName} ${executive.lastName}` : '';
      case EUserAssignment.DIVISION:
        const managingDirector =
          await this.userRepository.getUserByRoleAndAssignment(
            mainAssigment.entityId,
            mainAssigment.entityType,
            ERole.MANAGING_DIRECTOR,
            transaction,
          );
        return managingDirector
          ? `${managingDirector.firstName} ${managingDirector.lastName}`
          : '';
      case EUserAssignment.DEPARTMENT:
        const headOfDepartment =
          await this.userRepository.getUserByRoleAndAssignment(
            mainAssigment.entityId,
            mainAssigment.entityType,
            ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
            transaction,
          );
        return headOfDepartment
          ? `${headOfDepartment.firstName} ${headOfDepartment.lastName}`
          : '';
      case EUserAssignment.SUBSIDIARY:
        const subsidiaryCeo =
          await this.userRepository.getUserByRoleAndAssignment(
            mainAssigment.entityId,
            mainAssigment.entityType,
            ERole.SUBSIDIARY_CEO,
            transaction,
          );
        return subsidiaryCeo
          ? `${subsidiaryCeo.firstName} ${subsidiaryCeo.lastName}`
          : '';
    }
  }

  async addNewUser(user: IUserToSave, transaction?: Transaction) {
    return this.userRepository.create(user, transaction);
  }

  async getUserNameById(
    id: number | { id: number },
    throwError = false,
    transaction?: Transaction,
  ): Promise<User> {
    const userId = typeof id === 'number' ? id : id.id;
    const user = await this.userRepository.getUserNameById(userId, transaction);

    if (!user && throwError) {
      throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
    }

    return user;
  }

  private async checkAssignmentExisting(
    assignmentType: EUserAssignment,
    assignmentId: number,
  ) {
    switch (assignmentType) {
      case EUserAssignment.DEPARTMENT:
        const department = await this.departmentModel.findByPk(assignmentId);
        if (!department) {
          throw new BadRequestException(
            DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
          );
        }
        break;
      case EUserAssignment.DIVISION:
        const division = await this.divisionModel.findByPk(assignmentId);
        if (!division) {
          throw new BadRequestException(
            DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
          );
        }
        break;
      case EUserAssignment.CLUSTER:
        const cluster = await this.clusterModel.findByPk(assignmentId);
        if (!cluster) {
          throw new BadRequestException(
            CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND,
          );
        }
        break;
      case EUserAssignment.SUBSIDIARY:
        const subsidiary = await this.subsidiaryModel.findByPk(assignmentId);
        if (!subsidiary) {
          throw new BadRequestException(
            SUBSIDIARY_ERROR_VOCABULARY.SUBSIDIARY_NOT_FOUND,
          );
        }
        break;
    }
  }

  getUserAssignmentsForOp(user: User) {
    const roleAssignments: IUserRoleAssignment[] = [];

    user.roles.forEach((role) => {
      role.roleAssignments.forEach((assignment) => {
        if (assignment && assignment.entityType !== EUserAssignment.CLUSTER) {
          roleAssignments.push({
            entityId: assignment.entityId,
            entityType:
              assignment.entityType as unknown as EOperationPlanEntityType,
          });
        }
      });
    });

    return roleAssignments;
  }

  async getExecutiveOrDelegatedByUser(userId: number) {
    const [user] = await this.userRepository.getUserWithAssignedRoles(userId);
    if (!user) {
      return [];
    }

    const isExecutive = user.roles.find(
      (userRole) => userRole.role === ERole.EXECUTIVE,
    );
    if (isExecutive) {
      const assignment = isExecutive.roleAssignments.find(
        (elem) => elem.entityType === EUserAssignment.CLUSTER,
      );
      if (assignment) {
        const delegatedUser = await this.userRepository.getDelegatedAuthority(
          assignment.entityId,
        );
        if (delegatedUser) {
          return [delegatedUser.email];
        }
      }
    }

    const isDelegatedAuthority = user.roles.find(
      (userRole) => userRole.role === ERole.DELEGATED_AUTHORITY,
    );
    if (isDelegatedAuthority) {
      const assignment = isDelegatedAuthority.roleAssignments.find(
        (elem) => elem.entityType === EUserAssignment.CLUSTER,
      );
      if (assignment) {
        const executiveUser = await this.userRepository.getExecutive(
          assignment.entityId,
        );
        if (executiveUser) {
          return [executiveUser.email];
        }
      }
    }

    return [];
  }

  async activate(sessionUser: User, id: number) {
    if (sessionUser.id === id) {
      throw new BadRequestException(
        USER_ERROR_VOCABULARY.USER_CANNOT_UPDATE_HIMSELF,
      );
    }
    const transaction = await this.sequelize.transaction();

    try {
      const updated = await this.userRepository.update(
        { isActive: true },
        { where: { id }, transaction },
      );
      if (!updated) {
        throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
      }

      const user = await this.userRepository.getUserWithAssignedRoles(
        id,
        transaction,
      );
      if (!user.length) {
        throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
      }
      await transaction.commit();

      const reactivated = user[0];
      const snapshot = await this.buildAuditSnapshotForUser(reactivated);
      this.auditLogService.logAction({
        actionType: EAuditAction.REACTIVATE,
        entityType: EAuditEntity.USER,
        entityId: reactivated.id,
        entityName: `${reactivated.firstName} ${reactivated.lastName}`.trim(),
        actor: this.buildAuditActor(sessionUser),
        actorRoles: getDistinctActorRolesFromUser(sessionUser),
        metadata: this.buildUserAuditMetadata(reactivated),
        snapshot,
      });

      return reactivated;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response ? error.response : error?.message,
        error?.status || 500,
      );
    }
  }

  async clearAuthSession(userId: number): Promise<void> {
    await this.userRepository.update(
      { currentAuthTime: null } as Partial<User>,
      {
        where: { id: userId },
      },
    );
  }

  async logoutAndAudit(sessionUser: User): Promise<void> {
    await this.clearAuthSession(sessionUser.id);
    this.auditLogService.logAction({
      actionType: EAuditAction.LOGOUT,
      entityType: EAuditEntity.AUTHENTICATION,
      entityId: sessionUser.id,
      entityName: `${sessionUser.firstName} ${sessionUser.lastName}`.trim(),
      actor: this.buildAuditActor(sessionUser),
      actorRoles: getDistinctActorRolesFromUser(sessionUser),
      metadata: this.buildUserAuditMetadata(sessionUser),
    });
  }

  recordFailedLogin(email: string, reason: string): void {
    this.auditLogService.logAction({
      actionType: EAuditAction.FAILED_LOGIN,
      entityType: EAuditEntity.AUTHENTICATION,
      entityId: email,
      entityName: email,
      actor: { id: 0, email },
      metadata: {},
      extra: { reason },
    });
  }
}
