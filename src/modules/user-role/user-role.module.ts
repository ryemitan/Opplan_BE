import { UserRole } from '@common/database/models/user-role.model';
import { UserRoleRepository } from '@modules/user-role/user-role.repository';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';

@Module({
  imports: [SequelizeModule.forFeature([UserRole])],
  providers: [UserRoleService, UserRoleRepository],
  exports: [UserRoleService],
})
export class UserRoleModule {}
