import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { ClusterService } from '@modules/cluster/cluster.service';
import { UserModule } from '@modules/user/user.module';
import { ClusterController } from '@modules/cluster/cluster.controller';
import { ManagementUnitModule } from '@modules/management-unit/management-unit.module';
import { UserRoleModule } from '@modules/user-role/user-role.module';

@Module({
  imports: [
    SequelizeModule.forFeature([Cluster]),
    UserModule,
    ManagementUnitModule,
    UserRoleModule,
  ],
  providers: [ClusterService, ClusterRepository],
  controllers: [ClusterController],
  exports: [ClusterService],
})
export class ClusterModule {}
