import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { Department } from '@common/database/models/department.model';
import { DepartmentRepository } from '@modules/department/department.repository';
import { DepartmentService } from '@modules/department/department.service';
import { DepartmentController } from '@modules/department/department.controller';
import { DivisionModule } from '@modules/division/division.module';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { ManagementUnitModule } from '@modules/management-unit/management-unit.module';
import { UserRoleModule } from '@modules/user-role/user-role.module';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';
import { ObjectiveDataModule } from '@modules/objective/objective-data.module';
import { OperationPlanDataModule } from '@modules/operation-plan/operation-plan-data.module';

@Module({
  imports: [
    SequelizeModule.forFeature([Department]),
    UserModule,
    DivisionModule,
    ClusterModule,
    ManagementUnitModule,
    UserRoleModule,
    AssessmentLevelModule,
    ObjectiveDataModule,
    // AOP-6910: the list needs one OP-plan status read for `canUpgrade`. The
    // data-only module is deliberate — importing the full OperationPlanModule
    // forms a module-level cycle through FileModule that forwardRef cannot fix
    // (see the note on OperationPlanDataModule).
    OperationPlanDataModule,
  ],
  providers: [DepartmentService, DepartmentRepository],
  controllers: [DepartmentController],
  exports: [DepartmentService, DepartmentRepository],
})
export class DepartmentModule {}
