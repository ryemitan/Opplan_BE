import { Cluster } from '@common/database/models/cluster.model';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { JobTitle } from '@common/database/models/job-title.model';
import { User } from '@common/database/models/user.model';
import { Module } from '@nestjs/common';
import { UserController } from '@modules/user/user.controller';
import { UserService } from '@modules/user/user.service';
import { UserRepository } from '@modules/user/user.repository';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserRoleModule } from '@modules/user-role/user-role.module';
import { Subsidiary } from '@common/database/models/subsidiary.model';

@Module({
  imports: [
    SequelizeModule.forFeature([
      User,
      JobTitle,
      Cluster,
      Division,
      Department,
      Subsidiary,
    ]),
    UserRoleModule,
  ],
  providers: [UserService, UserRepository],
  controllers: [UserController],
  exports: [UserService, UserRepository],
})
export class UserModule {}
