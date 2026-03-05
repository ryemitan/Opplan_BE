import { Subsidiary } from '@common/database/models/subsidiary.model';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { UserModule } from '@modules/user/user.module';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SubsidiaryController } from './subsidiary.controller';
import { SubsidiaryRepository } from './subsidiary.repository';
import { SubsidiaryService } from './subsidiary.service';
import { ManagementUnitModule } from '@modules/management-unit/management-unit.module';
import { UserRoleModule } from '@modules/user-role/user-role.module';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';

@Module({
  imports: [
    SequelizeModule.forFeature([Subsidiary]),
    UserModule,
    ClusterModule,
    ManagementUnitModule,
    UserRoleModule,
    AssessmentLevelModule,
  ],
  providers: [SubsidiaryService, SubsidiaryRepository],
  controllers: [SubsidiaryController],
  exports: [SubsidiaryService, SubsidiaryRepository],
})
export class SubsidiaryModule {}
