import { UserRole } from '@common/database/models/user-role.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';

@Injectable()
export class UserRoleRepository extends PostgresAbstractRepository<UserRole> {
  constructor(
    @InjectModel(UserRole) private readonly userRoleModel: typeof UserRole,
  ) {
    super(userRoleModel);
  }
}
