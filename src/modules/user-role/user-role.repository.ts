import { UserRole } from '@common/database/models/user-role.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { Op, Transaction } from 'sequelize';
import { ERole } from '@modules/user-role/enums/role.enum';

@Injectable()
export class UserRoleRepository extends PostgresAbstractRepository<UserRole> {
  constructor(
    @InjectModel(UserRole) private readonly userRoleModel: typeof UserRole,
  ) {
    super(userRoleModel);
  }

  async destroyRolesWithMainAssignment(
    userId: number,
    transaction: Transaction,
  ) {
    const mainRole = await this.userRoleModel.findOne({
      where: { userId },
      include: [
        {
          model: RoleAssignment,
          required: true,
          where: { isMainAssignment: true },
        },
      ],
      transaction,
    });

    if (mainRole && mainRole.roleAssignments.length) {
      const { entityType, entityId } = mainRole.roleAssignments[0];
      const userRolesIds = (
        await this.userRoleModel.findAll({
          where: {
            userId,
            role: {
              [Op.in]: [
                ERole.STANDARD_USER,
                ERole.PLATFORM_ADMINISTRATOR,
                ERole.DEPARTMENT_ADMINISTRATOR,
                ERole.DIVISION_ADMINISTRATOR,
                ERole.CRR_ADMINISTRATOR,
                ERole.SUBSIDIARY_ADMINISTRATOR,
              ],
            },
          },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityType, entityId },
            },
          ],
          transaction,
        })
      ).map((role) => role.id);

      await this.userRoleModel.destroy({
        where: {
          id: {
            [Op.in]: userRolesIds,
          },
        },
        transaction,
      });
    }
  }
}
