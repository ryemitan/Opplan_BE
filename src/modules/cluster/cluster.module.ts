import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { ClusterPersonalAssistant } from '@common/database/models/cluster-personal-assistant.model';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { ClusterDelegatedAuthorityRepository } from '@modules/cluster/repositories/cluster-delegated-authority.repository';
import { ClusterPersonalAssistantRepository } from '@modules/cluster/repositories/cluster-personal-assistant.repository';
import { ClusterSpecialAssistantRepository } from '@modules/cluster/repositories/cluster-special-assistant.repository';
import { ClusterService } from '@modules/cluster/cluster.service';
import { UserModule } from '@modules/user/user.module';
import { ClusterController } from '@modules/cluster/cluster.controller';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Cluster,
      ClusterPersonalAssistant,
      ClusterDelegatedAuthority,
      ClusterSpecialAssistant,
    ]),
    UserModule,
  ],
  providers: [
    ClusterService,
    ClusterRepository,
    ClusterDelegatedAuthorityRepository,
    ClusterPersonalAssistantRepository,
    ClusterSpecialAssistantRepository,
  ],
  controllers: [ClusterController],
  exports: [ClusterService],
})
export class ClusterModule {}
