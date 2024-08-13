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
import { ManagementUnitHelper } from '@common/helpers/management.unit.helper';

@Module({
  imports: [
    SequelizeModule.forFeature([User, JobTitle, Cluster, Division, Department]),
    UserRoleModule,
  ],
  providers: [UserService, UserRepository, ManagementUnitHelper],
  controllers: [UserController],
  exports: [UserService, UserRepository],
})
export class UserModule {}
