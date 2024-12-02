import { Model, Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';

@Injectable()
export class OperationPlanCopyRepository extends MongoAbstractRepository<OperationPlanCopy> {
  constructor(
    @InjectModel(OperationPlanCopy.name)
    private readonly operationPlanCopyModel: Model<OperationPlanCopy>,
  ) {
    super(operationPlanCopyModel);
  }

  async getOPCopyByMainOpIdAndUserId(
    mainOpPlanId: string,
    userId: number,
  ): Promise<OperationPlanCopy> {
    return (await this.operationPlanCopyModel
      .findOne({
        mainOpPlanId: new Types.ObjectId(mainOpPlanId),
        createdByUser: userId,
      })
      .lean()
      .exec()) as unknown as OperationPlanCopy;
  }

  async getOPCopyByIdAndUserId(
    id: string,
    userId: number,
  ): Promise<OperationPlanCopy> {
    return (await this.operationPlanCopyModel
      .findOne({
        _id: new Types.ObjectId(id),
        createdByUser: userId,
      })
      .lean()
      .exec()) as unknown as OperationPlanCopy;
  }

  async removeOPCopies(lastUpdateDate: Date): Promise<string[]> {
    const documentsToDelete = await this.operationPlanCopyModel.find(
      { updatedAt: { $lt: lastUpdateDate } },
      { _id: 1 },
    );

    const idsToDelete = documentsToDelete.map((doc) => doc._id.toString());
    await this.operationPlanCopyModel.deleteMany({ _id: { $in: idsToDelete } });

    return idsToDelete;
  }
}
