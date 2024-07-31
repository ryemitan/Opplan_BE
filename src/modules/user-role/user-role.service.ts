import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { RoleAssignmentRepository } from '@modules/role-assignment/role-assignment.repository';
import { ERole } from '@modules/user-role/enums/role.enum';
import { IAddRoleToUser } from '@modules/user-role/interfaces/add-role-to-user.interface';
import { UserRoleRepository } from '@modules/user-role/user-role.repository';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ICreatedUserRoleResponse } from '@modules/user/interfaces/create-user-response.interface';
import { BadRequestException, Injectable } from '@nestjs/common';
import { Transaction } from 'sequelize';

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
          role === ERole.STANDARD_USER || role === ERole.PLATFORM_ADMINISTRATOR,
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
          role === ERole.DEPARTMENT_ADMINISTRATOR,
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
          role === ERole.DIVISION_ADMINISTRATOR,
      );
      if (!rolesAreValid) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.ASSIGMENT_DIVISION_CAN_HAVE_ONLY_SPECIFIED_ROLES,
        );
      }
    }
  }

  async addRolesToUser(
    data: IAddRoleToUser[],
    assignment: EUserAssignment,
    assignmentId: number,
    transaction?: Transaction,
  ): Promise<ICreatedUserRoleResponse[]> {
    const result = await this.userRoleRepository.bulkCreate(data, transaction);
    const roleAssignmentToCreate = result.map((userRole) => ({
      roleId: userRole.id,
      entityType: assignment,
      entityId: assignmentId,
    }));
    await this.roleAssigmentRepository.bulkCreate(
      roleAssignmentToCreate,
      transaction,
    );
    return result.map((item) => ({
      assignment,
      assignmentId,
      role: item.role,
    }));
  }
}
