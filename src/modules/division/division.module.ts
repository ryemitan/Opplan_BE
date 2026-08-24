import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { DivisionRepository } from '@modules/division/division.repository';
import { Division } from '@common/database/models/division.model';
import { DivisionService } from '@modules/division/division.service';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DivisionController } from '@modules/division/division.controller';
import { ManagementUnitModule } from '@modules/management-unit/management-unit.module';
import { UserRoleModule } from '@modules/user-role/user-role.module';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';
import { OperationPlanDataModule } from '@modules/operation-plan/operation-plan-data.module';

@Module({
  imports: [
    SequelizeModule.forFeature([Division]),
    UserModule,
    ClusterModule,
    ManagementUnitModule,
    UserRoleModule,
    AssessmentLevelModule,
    // AOP-7082: the list needs one OP-plan status read for `canDowngrade`. The
    // data-only module is deliberate — importing the full OperationPlanModule
    // forms a module-level cycle through FileModule that forwardRef cannot fix
    // (see the note on OperationPlanDataModule). DivisionModule must also never
    // import DepartmentModule: DepartmentModule already imports this one.
    OperationPlanDataModule,
  ],
  providers: [DivisionRepository, DivisionService],
  controllers: [DivisionController],
  exports: [DivisionService, DivisionRepository],
})
export class DivisionModule {}
