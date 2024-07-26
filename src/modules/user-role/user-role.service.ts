import { IAddRoleToUser } from '@modules/user-role/interfaces/add-role-to-user.interface';
import { UserRoleRepository } from '@modules/user-role/user-role.repository';
import { Injectable } from '@nestjs/common';
import { Transaction } from 'sequelize';

@Injectable()
export class UserRoleService {
  constructor(private readonly userRoleRepository: UserRoleRepository) {}

  async addRolesToUser(data: IAddRoleToUser[], transaction?: Transaction) {
    return this.userRoleRepository.bulkCreate(data, transaction);
  }
}
