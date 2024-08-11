import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { Op, Transaction } from 'sequelize';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';

@Injectable()
export class ClusterRepository extends PostgresAbstractRepository<Cluster> {
  constructor(
    @InjectModel(Cluster) private readonly clusterModel: typeof Cluster,
  ) {
    super(clusterModel);
  }

  async findAllByShortNames(
    shortNames: string[],
    transaction: Transaction,
  ): Promise<IClusterByShortName[]> {
    return (await this.clusterModel.findAll({
      where: {
        shortName: {
          [Op.in]: shortNames,
        },
      },
      attributes: ['id', 'shortName'],
      transaction,
    })) as IClusterByShortName[];
  }
}
