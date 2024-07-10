import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';

@Injectable()
export class ClusterSpecialAssistantRepository extends PostgresAbstractRepository<ClusterSpecialAssistant> {
  constructor(
    @InjectModel(ClusterSpecialAssistant)
    private readonly clusterSpecialAssistantModel: typeof ClusterSpecialAssistant,
  ) {
    super(clusterSpecialAssistantModel);
  }
}
