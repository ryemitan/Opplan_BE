import { Model } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import {
  EOperationPlanEntityType,
  EOperationPlanFilter,
} from '@common/enums/operation-plan.enum';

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

  async findAndCountAllOpPlans(
    filter: EOperationPlanFilter,
    options: { page?: number; limit?: number; sort?: any } = {},
  ) {
    const { page, limit, sort } = options;
    const currentYear = new Date().getFullYear();

    const filterObj: {
      year?: object;
    } = {};

    switch (filter) {
      case EOperationPlanFilter.ACTIVE:
        filterObj.year = { $gte: currentYear };
        break;
      case EOperationPlanFilter.PREVIOUS:
        filterObj.year = { $lt: currentYear };
        break;
      default:
        break;
    }

    const [rows, count] = await Promise.all([
      this.operationPlanModel
        .find(filterObj)
        .skip((page - 1) * limit)
        .limit(limit ? limit : 10)
        .sort(sort)
        .lean()
        .exec(),
      this.operationPlanModel.countDocuments(filterObj).exec(),
    ]);

    return { rows, count };
  }
}
