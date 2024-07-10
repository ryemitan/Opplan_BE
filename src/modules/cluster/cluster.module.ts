import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { ClusterPersonalAssistant } from '@common/database/models/cluster-personal-assistant.model';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { ClusterDelegatedAuthorityRepository } from '@modules/cluster/repositories/cluster-delegated-authority.repository';
import { ClusterPersonalAssistantRepository } from '@modules/cluster/repositories/cluster-personal-assistant.repository';
import { ClusterSpecialAssistantRepository } from '@modules/cluster/repositories/cluster-special-assistant.repository';
import { ClusterService } from '@modules/cluster/cluster.service';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Cluster,
      ClusterPersonalAssistant,
      ClusterDelegatedAuthority,
      ClusterSpecialAssistant,
    ]),
  ],
  providers: [
    ClusterService,
    ClusterRepository,
    ClusterDelegatedAuthorityRepository,
    ClusterPersonalAssistantRepository,
    ClusterSpecialAssistantRepository,
  ],
  controllers: [],
})
export class ClusterModule {}
