import { col, Op } from 'sequelize';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Transaction } from 'sequelize/types';
import { WorkEntitiesToOperationPlans } from '@common/database/models/work-entities-to-operation-plans.model';

@Injectable()
export class WorkEntityToOperationPlansRepository extends PostgresAbstractRepository<WorkEntitiesToOperationPlans> {
  constructor(
    @InjectModel(WorkEntitiesToOperationPlans)
    private readonly workEntitiesToOperationPlansModel: typeof WorkEntitiesToOperationPlans,
  ) {
    super(workEntitiesToOperationPlansModel);
  }

  async unAssignWorkEntitiesFromOP(operationPlanId: string, tx?: Transaction) {
    await this.workEntitiesToOperationPlansModel.destroy({
      where: { operationPlanId },
      transaction: tx,
    });
  }

  async anyAssignedForIds(ids: number[], tx?: Transaction): Promise<boolean> {
    if (!ids.length) return false;
    const row = await this.workEntitiesToOperationPlansModel.findOne({
      attributes: ['workEntityId'],
      where: { workEntityId: { [Op.in]: Array.from(new Set(ids)) } },
      transaction: tx,
      raw: true,
    });
    return !!row;
  }

  async findAllByWorkEntityId(workEntityId: number, tx?: Transaction) {
    return this.workEntitiesToOperationPlansModel.findAll({
      where: {
        workEntityId,
      },
      transaction: tx,
    });
  }

  async findOPsByWWorkEntityId(workEntityId: number, tx?: Transaction) {
    const rows = await this.workEntitiesToOperationPlansModel.findAll({
      attributes: ['operationPlanId'],
      where: { workEntityId },
      raw: true,
      transaction: tx,
    });
    const ids = rows.map((r) => r.operationPlanId);
    return Array.from(new Set(ids));
  }
}
