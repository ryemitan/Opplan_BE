import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { ClusterPersonalAssistant } from '@common/database/models/cluster-personal-assistant.model';

@Injectable()
export class ClusterPersonalAssistantRepository extends PostgresAbstractRepository<ClusterPersonalAssistant> {
  constructor(
    @InjectModel(ClusterPersonalAssistant)
    private readonly clusterPersonalAssistantModel: typeof ClusterPersonalAssistant,
  ) {
    super(clusterPersonalAssistantModel);
  }
}
