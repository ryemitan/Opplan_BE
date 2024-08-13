import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { UniqueShortNames } from '@common/database/models/unique-short-names.model';

@Injectable()
export class UniqueShortNamesRepository extends PostgresAbstractRepository<UniqueShortNames> {
  constructor(
    @InjectModel(UniqueShortNames)
    private readonly uniqueShortNamesModel: typeof UniqueShortNames,
  ) {
    super(uniqueShortNamesModel);
  }

  async findByShortName(
    shortName: string,
    transaction: Transaction,
  ): Promise<UniqueShortNames> {
    return this.uniqueShortNamesModel.findOne({
      where: {
        shortName,
      },
      attributes: ['id', 'shortName'],
      transaction,
    });
  }
}
