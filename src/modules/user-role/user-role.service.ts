import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { RoleAssignmentRepository } from '@modules/role-assignment/role-assignment.repository';
import { ERole } from '@modules/user-role/enums/role.enum';
import { IAddRoleToUser } from '@modules/user-role/interfaces/add-role-to-user.interface';
import { UserRoleRepository } from '@modules/user-role/user-role.repository';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ICreatedUserRoleResponse } from '@modules/user/interfaces/create-user-response.interface';
import { BadRequestException, Injectable } from '@nestjs/common';
import { Op, Transaction } from 'sequelize';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';

@Injectable()
export class UserRoleService {
  constructor(
    private readonly userRoleRepository: UserRoleRepository,
    private readonly roleAssigmentRepository: RoleAssignmentRepository,
  ) {}

  public validateRoles(roles: ERole[], assignment: EUserAssignment) {
    if (assignment === EUserAssignment.CLUSTER) {
      const rolesAreValid = roles.every(
        (role) =>
          role === ERole.STANDARD_USER ||
          role === ERole.PLATFORM_ADMINISTRATOR ||
          role === ERole.CRR_ADMINISTRATOR,
      );
      if (!rolesAreValid) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.ASSIGMENT_CLUSTER_CAN_HAVE_ONLY_SPECIFIED_ROLES,
        );
      }
    }

    if (assignment === EUserAssignment.DEPARTMENT) {
      const rolesAreValid = roles.every(
        (role) =>
          role === ERole.STANDARD_USER ||
          role === ERole.PLATFORM_ADMINISTRATOR ||
          role === ERole.CRR_ADMINISTRATOR ||
          role === ERole.DEPARTMENT_ADMINISTRATOR ||
          role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
      );
      if (!rolesAreValid) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.ASSIGMENT_DEPARTMENT_CAN_HAVE_ONLY_SPECIFIED_ROLES,
        );
      }
    }

    if (assignment === EUserAssignment.DIVISION) {
      const rolesAreValid = roles.every(
        (role) =>
          role === ERole.STANDARD_USER ||
          role === ERole.PLATFORM_ADMINISTRATOR ||
          role === ERole.CRR_ADMINISTRATOR ||
          role === ERole.DIVISION_ADMINISTRATOR,
      );
      if (!rolesAreValid) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.ASSIGMENT_DIVISION_CAN_HAVE_ONLY_SPECIFIED_ROLES,
        );
      }
    }
    if (assignment === EUserAssignment.SUBSIDIARY) {
      const rolesAreValid = roles.every(
        (role) =>
          role === ERole.STANDARD_USER ||
          role === ERole.PLATFORM_ADMINISTRATOR ||
          role === ERole.SUBSIDIARY_ADMINISTRATOR ||
          role === ERole.CRR_ADMINISTRATOR,
      );
      if (!rolesAreValid) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.ASSIGMENT_SUBSIDIARY_CAN_HAVE_ONLY_SPECIFIED_ROLES,
        );
      }
    }
    // CRR_ADMINISTRATOR_MUST_HAVE_PLATFORM_ADMINISTRATOR_ROLE
    if (
      roles.includes(ERole.CRR_ADMINISTRATOR) &&
      !roles.includes(ERole.PLATFORM_ADMINISTRATOR)
    ) {
      throw new BadRequestException(
        USER_ERROR_VOCABULARY.CRR_ADMINISTRATOR_MUST_HAVE_PLATFORM_ADMINISTRATOR_ROLE,
      );
    }
  }

  async getExistingUserRoles(
    userRoles: IAddRoleToUser[],
    transaction?: Transaction,
  ) {
    return this.userRoleRepository.findAll(transaction, {
      userId: userRoles.map((userRole) => userRole.userId),
    });
  }

  async addRolesToUser(
    data: IAddRoleToUser[],
    assignment: EUserAssignment,
    assignmentId: number,
    transaction?: Transaction,
  ): Promise<ICreatedUserRoleResponse[]> {
    const existingRoles = await this.getExistingUserRoles(data, transaction);
    const existingUserRoleSet = new Set(
      existingRoles.map((ur) => `${ur.userId}-${ur.role}`),
    );

    const uniqueUserRoles = data.filter(
      (ur) => !existingUserRoleSet.has(`${ur.userId}-${ur.role}`),
    );

    let createdRoles = [];
    if (uniqueUserRoles.length > 0) {
      createdRoles = await this.userRoleRepository.bulkCreate(
        uniqueUserRoles,
        transaction,
      );
    }

    const allUserRolesFromData = [...createdRoles, ...existingRoles].filter(
      (role) =>
        data.some((ur) => ur.userId === role.userId && ur.role === role.role),
    );
    const existingRoleAssignments = await this.roleAssigmentRepository.findAll(
      transaction,
      {
        entityType: assignment,
        entityId: assignmentId,
        roleId: allUserRolesFromData.map((userRole) => userRole.id),
      },
    );

    const existingRoleAssignmentSet = new Set(
      existingRoleAssignments.map(
        (ra) => `${ra.roleId}-${ra.entityType}-${ra.entityId}`,
      ),
    );

    const standardUserRole = createdRoles.find(
      (el) => el.role === ERole.STANDARD_USER,
    );

    const roleAssignmentToCreate = allUserRolesFromData
      .filter(
        (userRole) =>
          !existingRoleAssignmentSet.has(
            `${userRole.id}-${assignment}-${assignmentId}`,
          ),
      )
      .map((userRole) => {
        return {
          roleId: userRole?.id,
          entityType: assignment,
          entityId: assignmentId,
          isMainAssignment: userRole?.id === standardUserRole?.id,
        };
      });

    if (roleAssignmentToCreate.length > 0) {
      await this.roleAssigmentRepository.bulkCreate(
        roleAssignmentToCreate,
        transaction,
      );
    }

    return createdRoles.map((item) => ({
      assignment,
      assignmentId,
      role: item.role,
    }));
  }

  async removeRoleAssignment(
    entityId: number,
    entityType: EUserAssignment,
    role: ERole,
    transaction?: Transaction,
  ) {
    const userRole = await this.userRoleRepository.findAll(
      transaction,
      {
        role,
      },
      [
        {
          model: RoleAssignment,
          as: 'roleAssignments',
          where: {
            entityId,
            entityType,
          },
          required: true,
        },
      ],
    );

    const userIds = userRole.map((user) => user.userId);
    const userRoles = await this.userRoleRepository.findAll(
      transaction,
      {
        role,
        userId: {
          [Op.in]: userIds,
        },
      },
      [
        {
          model: RoleAssignment,
          as: 'roleAssignments',
        },
      ],
    );

    const roleAssignmentToDelete: number[] = [];
    const userRolesToDelete: number[] = [];

    userRoles.forEach((role) => {
      const { roleAssignments, id } = role;

      if (roleAssignments && roleAssignments.length > 1) {
        // Match on entityType as well: department and division ids come from
        // independent sequences, so a bare entityId match could delete an
        // assignment of the same numeric id on the other entity type
        // (AOP-4875 conversion flows add-then-remove within one transaction).
        roleAssignmentToDelete.push(
          roleAssignments.find(
            (assignment) =>
              assignment.entityId === entityId &&
              assignment.entityType === entityType,
          ).id,
        );
      } else {
        userRolesToDelete.push(id);
      }
    });

    if (roleAssignmentToDelete.length) {
      await this.roleAssigmentRepository.delete({
        where: {
          id: {
            [Op.in]: roleAssignmentToDelete,
          },
        },
        transaction,
      });
    }

    if (userRolesToDelete.length) {
      await this.userRoleRepository.delete({
        where: {
          id: {
            [Op.in]: userRolesToDelete,
          },
        },
        transaction,
      });
    }
  }

  async storeUserRole(
    userId: number,
    role: ERole,
    entityId: number,
    entityType: EUserAssignment,
    transaction?: Transaction,
  ) {
    const userRole = await this.userRoleRepository.create(
      { userId, role },
      transaction,
    );

    await this.roleAssigmentRepository.create(
      {
        roleId: userRole.id,
        entityId,
        entityType,
        isMainAssignment: role === ERole.STANDARD_USER,
      },
      transaction,
    );
  }

  async checkIsAnyRolesAssignedToEntity(
    entityId: number,
    entityType: EUserAssignment,
    transaction?: Transaction,
    throwError = true,
  ): Promise<boolean> {
    const assignedRoles =
      await this.roleAssigmentRepository.findRoleAssignedToEntity(
        entityId,
        entityType,
        transaction,
      );

    if (assignedRoles && throwError) {
      throw new BadRequestException(
        COMMON_ERROR_VOCABULARY.ENTITY_WITH_ASSIGNED_USERS_CAN_NOT_BE_DELETED,
      );
    }

    return !!assignedRoles;
  }

  async removeUserRolesByUserId(userId: number, transaction?: Transaction) {
    await this.userRoleRepository.destroyRolesWithMainAssignment(
      userId,
      transaction,
    );
  }
}
