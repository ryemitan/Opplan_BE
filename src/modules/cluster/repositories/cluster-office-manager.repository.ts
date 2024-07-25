import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { ClusterOfficeManager } from '@common/database/models/cluster-office-manager.model';

@Injectable()
export class ClusterOfficeManagerRepository extends PostgresAbstractRepository<ClusterOfficeManager> {
  constructor(
    @InjectModel(ClusterOfficeManager)
    private readonly clusterOfficeManagerModel: typeof ClusterOfficeManager,
  ) {
    super(clusterOfficeManagerModel);
  }
}
