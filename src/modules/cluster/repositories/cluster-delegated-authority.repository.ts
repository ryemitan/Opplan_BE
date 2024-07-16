import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';

@Injectable()
export class ClusterDelegatedAuthorityRepository extends PostgresAbstractRepository<ClusterDelegatedAuthority> {
  constructor(
    @InjectModel(ClusterDelegatedAuthority)
    private readonly clusterDelegatedAuthorityModel: typeof ClusterDelegatedAuthority,
  ) {
    super(clusterDelegatedAuthorityModel);
  }
}
