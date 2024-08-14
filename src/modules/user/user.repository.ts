import { User } from '@common/database/models/user.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { ERole } from '@modules/user-role/enums/role.enum';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction } from 'sequelize';
import { UserRole } from '@common/database/models/user-role.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { Division } from '@common/database/models/division.model';
import { Sequelize } from 'sequelize-typescript';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { Department } from '@common/database/models/department.model';
import {
  IUserByEmail,
  IUserByEmployeeId,
} from '@common/interfaces/user.interface';

@Injectable()
export class UserRepository extends PostgresAbstractRepository<User> {
  constructor(@InjectModel(User) private readonly userModel: typeof User) {
    super(userModel);
  }

  async findAllByEmails(emails: string[]) {
    return (await this.userModel.findAll({
      where: {
        email: {
          [Op.in]: emails,
        },
      },
      attributes: ['id', 'email'],
    })) as IUserByEmail[];
  }

  async findAllByIds(ids: number[]) {
    return this.userModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
    });
  }

  async findOneByEmail(data: { email: string; include?: object[] }) {
    return this.userModel.findOne({
      where: { email: data.email },
      include: data.include ? data.include : [],
    });
  }

  async findOneByEmployeeId(employeeId: string) {
    return this.userModel.findOne({
      where: { employeeId },
    });
  }

  async getUserWithAssignedRoles(id: number) {
    return this.userModel.findAll({
      where: { id },
      include: [
        {
          model: UserRole,
          as: 'roles',
          include: [
            {
              model: RoleAssignment,
              as: 'roleAssignments',
              required: true,
              include: [
                {
                  model: Division,
                  as: 'division',
                  required: false,
                  where: Sequelize.literal(
                    `"roles->roleAssignments"."entityType" = '${EUserAssignment.DIVISION}'`,
                  ),
                  include: [
                    {
                      model: Department,
                      as: 'departments',
                      required: false,
                    },
                  ],
                },
                {
                  model: Department,
                  as: 'department',
                  required: false,
                  where: Sequelize.literal(
                    `"roles->roleAssignments"."entityType" = '${EUserAssignment.DEPARTMENT}'`,
                  ),
                },
              ],
            },
          ],
        },
      ],
    });
  }

  async findAllByEmployeeId(
    employeeIds: string[],
  ): Promise<IUserByEmployeeId[]> {
    return (await this.userModel.findAll({
      where: {
        employeeId: {
          [Op.in]: employeeIds,
        },
      },
      attributes: ['id', 'employeeId'],
    })) as IUserByEmployeeId[];
  }

  async getUserNameById(id: number, transaction?: Transaction) {
    return this.userModel.findOne({
      where: { id },
      attributes: ['firstName', 'lastName', 'id'],
      transaction,
    });
  }

  async getUserByRoleAndAssignment(
    entityId: number,
    entityType: EUserAssignment,
    role: ERole,
    transaction?: Transaction,
  ) {
    return this.userModel.findOne({
      include: [
        {
          model: UserRole,
          required: true,
          where: { role },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId, entityType },
            },
          ],
        },
      ],
      transaction,
    });
  }
}
