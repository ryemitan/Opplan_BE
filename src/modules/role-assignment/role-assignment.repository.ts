import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { Transaction } from 'sequelize';

@Injectable()
export class RoleAssignmentRepository extends PostgresAbstractRepository<RoleAssignment> {
  constructor(
    @InjectModel(RoleAssignment)
    private readonly roleAssignmentModel: typeof RoleAssignment,
  ) {
    super(roleAssignmentModel);
  }

  async findAllRolesAssignedToEntity(
    entityId: number,
    entityType: EUserAssignment,
    transaction?: Transaction,
  ): Promise<RoleAssignment[]> {
    return this.roleAssignmentModel.findAll({
      where: {
        entityId,
        entityType,
      },
      transaction,
    });
  }
}
