import { Module } from '@nestjs/common';
import { JobTitleModule } from '@modules/job-title/job-title.module';
import { ManagementUnitHelper } from '@common/helpers/management.unit.helper';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DivisionModule } from '@modules/division/division.module';
import { DepartmentModule } from '@modules/department/department.module';
import { FileService } from '@modules/file/file.service';
import { FileController } from '@modules/file/file.controller';
import { UserModule } from '@modules/user/user.module';
import { UserRoleModule } from '@modules/user-role/user-role.module';

@Module({
  imports: [
    UserModule,
    ClusterModule,
    DivisionModule,
    DepartmentModule,
    JobTitleModule,
    UserRoleModule,
  ],
  providers: [FileService, ManagementUnitHelper],
  controllers: [FileController],
  exports: [FileService],
})
export class FileModule {}
