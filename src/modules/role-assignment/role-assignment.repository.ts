import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { Op, Transaction } from 'sequelize';
import { UserRole } from '@common/database/models/user-role.model';
import { ERole } from '@modules/user-role/enums/role.enum';

@Injectable()
export class RoleAssignmentRepository extends PostgresAbstractRepository<RoleAssignment> {
  constructor(
    @InjectModel(RoleAssignment)
    private readonly roleAssignmentModel: typeof RoleAssignment,
  ) {
    super(roleAssignmentModel);
  }

  async findRoleAssignedToEntity(
    entityId: number,
    entityType: EUserAssignment,
    transaction?: Transaction,
  ) {
    return this.roleAssignmentModel.findOne({
      where: {
        entityId,
        entityType,
        isMainAssignment: true,
      },
      attributes: ['id', 'roleId'],
      transaction,
    });
  }

  async findAllRolesAssignedToEntityByRolesArr(
    entityId: number,
    entityType: EUserAssignment,
    roles: ERole[],
    requesterId: number,
    transaction?: Transaction,
  ): Promise<RoleAssignment[]> {
    return this.roleAssignmentModel.findAll({
      where: {
        entityId,
        entityType,
      },
      include: [
        {
          model: UserRole,
          where: {
            role: { [Op.in]: roles },
            userId: {
              [Op.not]: requesterId,
            },
          },
        },
      ],
      transaction,
    });
  }

  async removeAssignedRolesByEntity(
    entityId: number,
    entityType: EUserAssignment,
    transaction?: Transaction,
  ) {
    await this.roleAssignmentModel.destroy({
      where: {
        entityId,
        entityType,
      },
      transaction,
    });
  }
}
