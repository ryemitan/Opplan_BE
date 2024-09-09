import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { TargetType } from '@common/database/models/target-type.model';
import { Transaction } from 'sequelize';

@Injectable()
export class TargetTypeRepository extends PostgresAbstractRepository<TargetType> {
  constructor(
    @InjectModel(TargetType)
    private readonly targetTypeModel: typeof TargetType,
  ) {
    super(targetTypeModel);
  }

  async findAndCountAllTargetTypes(data: {
    page?: number;
    limit?: number;
    transaction?: Transaction;
  }): Promise<{ rows: TargetType[]; count: number }> {
    const { page, limit, transaction } = data;
    const offset = (page - 1) * limit;

    return this.targetTypeModel.findAndCountAll({
      order: [['createdAt', 'DESC']],
      limit,
      offset,
      transaction,
    });
  }
}
