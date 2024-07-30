import { RoleAssignmentRepository } from '@modules/role-assignment/role-assignment.repository';
import { IAddRoleToUser } from '@modules/user-role/interfaces/add-role-to-user.interface';
import { UserRoleRepository } from '@modules/user-role/user-role.repository';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ICreatedUserRoleResponse } from '@modules/user/interfaces/create-user-response.interface';
import { Injectable } from '@nestjs/common';
import { Transaction } from 'sequelize';

@Injectable()
export class UserRoleService {
  constructor(
    private readonly userRoleRepository: UserRoleRepository,
    private readonly roleAssigmentRepository: RoleAssignmentRepository,
  ) {}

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
