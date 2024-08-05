import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { ClusterService } from '@modules/cluster/cluster.service';
import { UserModule } from '@modules/user/user.module';
import { ClusterController } from '@modules/cluster/cluster.controller';
import { ManagementUnitHelper } from '@common/helpers/management.unit.helper';

@Module({
  imports: [SequelizeModule.forFeature([Cluster]), UserModule],
  providers: [ClusterService, ClusterRepository, ManagementUnitHelper],
  controllers: [ClusterController],
  exports: [ClusterService],
})
export class ClusterModule {}
