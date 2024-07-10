import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';

@Injectable()
export class ClusterRepository extends PostgresAbstractRepository<Cluster> {
  constructor(
    @InjectModel(Cluster) private readonly clusterModel: typeof Cluster,
  ) {
    super(clusterModel);
  }
}
