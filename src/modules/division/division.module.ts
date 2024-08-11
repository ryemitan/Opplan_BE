import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { DivisionRepository } from '@modules/division/division.repository';
import { Division } from '@common/database/models/division.model';
import { DivisionService } from '@modules/division/division.service';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DivisionController } from '@modules/division/division.controller';
import { ManagementUnitHelper } from '@common/helpers/management.unit.helper';

@Module({
  imports: [SequelizeModule.forFeature([Division]), UserModule, ClusterModule],
  providers: [DivisionRepository, DivisionService, ManagementUnitHelper],
  controllers: [DivisionController],
  exports: [DivisionService],
})
export class DivisionModule {}
