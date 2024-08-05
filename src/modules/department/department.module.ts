import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { Department } from '@common/database/models/department.model';
import { DepartmentPersonalAssistant } from '@common/database/models/department-personal-assistant.model';
import { DepartmentRepository } from '@modules/department/department.repository';
import { DepartmentService } from '@modules/department/department.service';
import { DepartmentController } from '@modules/department/department.controller';
import { DivisionModule } from '@modules/division/division.module';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DepartmentOfficeManager } from '@common/database/models/department-office-manager.model';
import { ManagementUnitHelper } from '@common/helpers/management.unit.helper';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Department,
      DepartmentPersonalAssistant,
      DepartmentOfficeManager,
    ]),
    UserModule,
    DivisionModule,
    ClusterModule,
  ],
  providers: [DepartmentService, DepartmentRepository, ManagementUnitHelper],
  controllers: [DepartmentController],
  exports: [DepartmentService],
})
export class DepartmentModule {}
