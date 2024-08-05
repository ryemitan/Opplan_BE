import { User } from '@common/database/models/user.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';

@Injectable()
export class UserRepository extends PostgresAbstractRepository<User> {
  constructor(@InjectModel(User) private readonly userModel: typeof User) {
    super(userModel);
  }

  async findAllByEmails(emails: string[]) {
    return this.userModel.findAll({
      where: {
        email: {
          [Op.in]: emails,
        },
      },
    });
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
}
