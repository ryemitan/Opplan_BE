import { Model } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import {
  EOperationPlanEntityType,
  EOperationPlanFilter,
} from '@common/enums/operation-plan.enum';
import { IOPEntityIds } from '@common/interfaces/operation-plan.interface';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';

@Injectable()
export class OperationPlanRepository extends MongoAbstractRepository<OperationPlan> {
  constructor(
    @InjectModel(OperationPlan.name)
    private readonly operationPlanModel: Model<OperationPlan>,
  ) {
    super(operationPlanModel);
  }

  async findAndCountAllOpPlans(
    filter: EOperationPlanFilter,
    opPlanEntityIds: IOPEntityIds,
    options: { page?: number; limit?: number; sort?: any } = {},
  ) {
    const { page, limit, sort } = options;
    const { departmentIds, divisionIds } = opPlanEntityIds;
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

    const queryConditions = [];

    if (divisionIds.length > 0) {
      queryConditions.push({
        entityId: { $in: divisionIds },
        entityType: EOperationPlanEntityType.DIVISION,
      });
    }

    if (departmentIds.length > 0) {
      queryConditions.push({
        entityId: { $in: departmentIds },
        entityType: EOperationPlanEntityType.DEPARTMENT,
      });
    }

    const [rows, count] = await Promise.all([
      this.operationPlanModel
        .find({
          ...filterObj,
          $or: queryConditions,
        })
        .skip((page - 1) * limit)
        .limit(limit ? limit : null)
        .sort(sort)
        .lean()
        .exec(),
      this.operationPlanModel
        .countDocuments({
          ...filterObj,
          $or: queryConditions,
        })
        .exec(),
    ]);

    return { rows, count };
  }

  async getAllOPEntities() {
    return this.operationPlanModel
      .find({}, { entityId: 1, entityType: 1 })
      .lean()
      .exec();
  }

  async getAllOPTitlesByIds(opPlanIds: string[]) {
    return this.operationPlanModel
      .find(
        {
          _id: {
            $in: opPlanIds,
          },
        },
        { title: 1 },
      )
      .lean()
      .exec();
  }

  async getOPbyEntityEndStatuses(
    entityIds: number[],
    entityType: EOperationPlanEntityType,
    statuses: EOperationPlanStatus[],
  ) {
    return this.operationPlanModel
      .find(
        {
          status: {
            $in: statuses.length
              ? statuses
              : Object.values(EOperationPlanStatus),
          },
          entityId: {
            $in: entityIds,
          },
          entityType,
        },
        { entityId: 1, entityType: 1, _id: 1, status: 1 },
      )
      .lean()
      .exec();
  }

  async getOPByStatuses(statuses: EOperationPlanStatus[]) {
    return this.operationPlanModel
      .find(
        {
          status: {
            $in: statuses,
          },
        },
        { entityId: 1, entityType: 1, _id: 1, status: 1 },
      )
      .lean()
      .exec();
  }

  async findAllByIdsArr(opIds: string[]) {
    return this.operationPlanModel
      .find({
        _id: {
          $in: opIds,
        },
      })
      .lean()
      .exec();
  }

  async getOPTitles(ids: string[]) {
    return (await this.operationPlanModel
      .find(
        {
          _id: {
            $in: ids,
          },
        },
        { title: 1 },
      )
      .lean()
      .exec()) as unknown as { title: string }[];
  }

  async getOPStatusAndId(
    status: EOperationPlanStatus,
    entityId: number,
    entityType: EOperationPlanEntityType,
  ) {
    return (await this.operationPlanModel
      .find(
        {
          status,
          entityId,
          entityType,
        },
        { _id: 1, status: 1 },
      )
      .lean()
      .exec()) as unknown as { _id: string; status: EOperationPlanStatus };
  }

  async updateOnEditFlag(
    id: string,
    onEdit: boolean,
    changedByUser: number,
  ): Promise<void> {
    await this.operationPlanModel
      .findByIdAndUpdate(id, {
        onEdit,
        changedByUser,
      })
      .exec();
  }

  async updateOnEditFlagWhereEditNotActive(activityRestrictionDate: Date) {
    await this.operationPlanModel.updateMany(
      { onEdit: true, updatedAt: { $lt: activityRestrictionDate } },
      { $set: { onEdit: false } },
    );
  }
}
