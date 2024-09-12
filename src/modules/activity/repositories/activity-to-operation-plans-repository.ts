import { Op } from 'sequelize';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Transaction } from 'sequelize/types';

@Injectable()
export class ActivityToOperationPlansRepository extends PostgresAbstractRepository<ActivitiesToOperationPlans> {
  constructor(
    @InjectModel(ActivitiesToOperationPlans)
    private readonly activitiesToOperationPlansModel: typeof ActivitiesToOperationPlans,
  ) {
    super(activitiesToOperationPlansModel);
  }

  async unassignActivityFromOP(
    operationPlanId: string,
    activityIdIdsArr?: number[],
    transaction?: Transaction,
  ) {
    const where: {
      activityId?: object;
      operationPlanId: string;
    } = {
      operationPlanId,
    };

    if (activityIdIdsArr && activityIdIdsArr.length) {
      where.activityId = {
        [Op.in]: activityIdIdsArr,
      };
    }

    await this.activitiesToOperationPlansModel.destroy({
      where,
      transaction,
    });
  }

  async findOneById(activityId: number, transaction?: Transaction) {
    return this.activitiesToOperationPlansModel.findOne({
      where: {
        activityId,
      },
      transaction,
    });
  }

  async findAllCombinationsByActivityId(
    activityId: number,
    transaction?: Transaction,
  ) {
    return this.activitiesToOperationPlansModel.findAll({
      where: {
        activityId,
      },
      transaction,
    });
  }
}
