import { Module } from '@nestjs/common';
import { JobTitleModule } from '@modules/job-title/job-title.module';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DivisionModule } from '@modules/division/division.module';
import { DepartmentModule } from '@modules/department/department.module';
import { FileService } from '@modules/file/file.service';
import { FileController } from '@modules/file/file.controller';
import { UserModule } from '@modules/user/user.module';
import { UserRoleModule } from '@modules/user-role/user-role.module';
import { SequelizeModule } from '@nestjs/sequelize';
import { UploadedFile } from '@common/database/models/uploaded-file.model';
import { UploadedFileRepository } from '@modules/file/uploaded-file.repository';
import { SubsidiaryModule } from '@modules/subsidiary/subsidiary.module';

@Module({
  imports: [
    UserModule,
    ClusterModule,
    DivisionModule,
    DepartmentModule,
    SubsidiaryModule,
    JobTitleModule,
    UserRoleModule,
    SequelizeModule.forFeature([UploadedFile]),
  ],
  providers: [FileService, UploadedFileRepository],
  controllers: [FileController],
  exports: [FileService],
})
export class FileModule {}
