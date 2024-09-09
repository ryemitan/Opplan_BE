import { Op } from 'sequelize';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Transaction } from 'sequelize/types';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';

@Injectable()
export class MeasureToOperationPlansRepository extends PostgresAbstractRepository<MeasureToOperationPlan> {
  constructor(
    @InjectModel(MeasureToOperationPlan)
    private readonly measureToOperationPlan: typeof MeasureToOperationPlan,
  ) {
    super(measureToOperationPlan);
  }

  async unassignMeasureFromOP(
    operationPlanId: string,
    measureIdsArr?: number[],
    transaction?: Transaction,
  ) {
    const where: {
      measureId?: object;
      operationPlanId: string;
    } = {
      operationPlanId,
    };

    if (measureIdsArr && measureIdsArr.length) {
      where.measureId = {
        [Op.in]: measureIdsArr,
      };
    }

    await this.measureToOperationPlan.destroy({
      where,
      transaction,
    });
  }

  async findOneById(measureId: number, transaction?: Transaction) {
    return this.measureToOperationPlan.findOne({
      where: {
        measureId,
      },
      transaction,
    });
  }

  async findAllById(measureId: number, transaction?: Transaction) {
    return this.measureToOperationPlan.findAll({
      where: {
        measureId,
      },
      transaction,
    });
  }
}
