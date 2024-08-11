import { User } from '@common/database/models/user.model';
import { Module } from '@nestjs/common';
import { UserController } from '@modules/user/user.controller';
import { UserService } from '@modules/user/user.service';
import { UserRepository } from '@modules/user/user.repository';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserRoleModule } from '@modules/user-role/user-role.module';
import { ManagementUnitHelper } from '@common/helpers/management.unit.helper';

@Module({
  imports: [SequelizeModule.forFeature([User]), UserRoleModule],
  providers: [UserService, UserRepository, ManagementUnitHelper],
  controllers: [UserController],
  exports: [UserService, UserRepository],
})
export class UserModule {}
