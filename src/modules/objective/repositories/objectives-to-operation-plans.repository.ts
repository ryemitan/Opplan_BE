import { Op } from 'sequelize';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Transaction } from 'sequelize/types';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';

@Injectable()
export class ObjectivesToOperationPlansRepository extends PostgresAbstractRepository<ObjectivesToOperationPlans> {
  constructor(
    @InjectModel(ObjectivesToOperationPlans)
    private readonly objectivesToOperationPlansModel: typeof ObjectivesToOperationPlans,
  ) {
    super(objectivesToOperationPlansModel);
  }

  async unassignObjectiveFromOP(
    operationPlanId: string,
    objectiveIdsArr?: number[],
    transaction?: Transaction,
  ) {
    const where: {
      objectiveId?: object;
      operationPlanId: string;
    } = {
      operationPlanId,
    };

    if (objectiveIdsArr && objectiveIdsArr.length) {
      where.objectiveId = {
        [Op.in]: objectiveIdsArr,
      };
    }

    await this.objectivesToOperationPlansModel.destroy({
      where,
      transaction,
    });
  }

  async findOneById(objectiveId: number, transaction?: Transaction) {
    return this.objectivesToOperationPlansModel.findOne({
      where: {
        objectiveId,
      },
      transaction,
    });
  }

  async findAllCombinationsByObjectiveId(
    objectiveId: number,
    transaction?: Transaction,
  ) {
    return this.objectivesToOperationPlansModel.findAll({
      where: {
        objectiveId,
      },
      transaction,
    });
  }

  async findAllByObjectiveIds(
    objectiveIds: number[],
    transaction?: Transaction,
  ): Promise<ObjectivesToOperationPlans[]> {
    if (!objectiveIds.length) {
      return [];
    }

    return this.objectivesToOperationPlansModel.findAll({
      where: {
        objectiveId: {
          [Op.in]: objectiveIds,
        },
      },
      transaction,
    });
  }
}
