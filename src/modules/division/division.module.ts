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

@Module({
  imports: [
    SequelizeModule.forFeature([Division]),
    UserModule,
    ClusterModule,
    ManagementUnitModule,
    UserRoleModule,
    AssessmentLevelModule,
  ],
  providers: [DivisionRepository, DivisionService],
  controllers: [DivisionController],
  exports: [DivisionService, DivisionRepository],
})
export class DivisionModule {}
