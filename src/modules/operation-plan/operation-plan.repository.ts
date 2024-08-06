import { FlattenMaps, Model, Require_id } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

@Injectable()
export class OperationPlanRepository extends MongoAbstractRepository<OperationPlan> {
  constructor(
    @InjectModel(OperationPlan.name)
    private readonly operationPlanModel: Model<OperationPlan>,
  ) {
    super(operationPlanModel);
  }

  async findOneByEntityId(
    entityId: number,
    entityType: EOperationPlanEntityType,
  ) {
    return this.operationPlanModel
      .findOne({
        entityId,
        entityType,
      })
      .lean()
      .exec();
  }
}
