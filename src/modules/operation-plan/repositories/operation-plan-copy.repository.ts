import { Model, Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';
import { IRemoveOPCopyResponse } from '@common/interfaces/operation-plan.interface';
import { scanTierIdsInUse } from '@modules/operation-plan/utils/tier-usage-scan.util';

@Injectable()
export class OperationPlanCopyRepository extends MongoAbstractRepository<OperationPlanCopy> {
  constructor(
    @InjectModel(OperationPlanCopy.name)
    private readonly operationPlanCopyModel: Model<OperationPlanCopy>,
  ) {
    super(operationPlanCopyModel);
  }

  /**
   * The set of op-type tier ids referenced by any per-user draft copy, scanned
   * depth-independently across the copy's `sections` tree (AOP-1234). A draft
   * that tags a tier counts as usage. `activeYearOnly` restricts to
   * current/future planning years for the Retire check.
   */
  async getOpTierIdsInUse(activeYearOnly = false): Promise<Set<number>> {
    return scanTierIdsInUse(this.operationPlanCopyModel, activeYearOnly);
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

  async removeOPCopies(lastUpdateDate: Date): Promise<IRemoveOPCopyResponse[]> {
    const documentsToDelete = await this.operationPlanCopyModel.find(
      { updatedAt: { $lt: lastUpdateDate } },
      { _id: 1, mainOpPlanId: 1 },
    );

    const idsToDelete = documentsToDelete.map((doc) => doc._id.toString());
    await this.operationPlanCopyModel.deleteMany({ _id: { $in: idsToDelete } });

    return documentsToDelete as unknown as IRemoveOPCopyResponse[];
  }

  async removeOPCopiesByMainOpId(
    mainOpPlanId: string,
  ): Promise<IRemoveOPCopyResponse[]> {
    const documentsToDelete = await this.operationPlanCopyModel.find(
      { mainOpPlanId: new Types.ObjectId(mainOpPlanId) },
      { _id: 1, mainOpPlanId: 1 },
    );

    const idsToDelete = documentsToDelete.map((doc) => doc._id.toString());
    if (idsToDelete.length) {
      await this.operationPlanCopyModel.deleteMany({
        _id: { $in: idsToDelete },
      });
    }

    return documentsToDelete as unknown as IRemoveOPCopyResponse[];
  }

  async countCopiesByMainOpId(mainOpPlanId: string): Promise<number> {
    return this.operationPlanCopyModel
      .countDocuments({ mainOpPlanId: new Types.ObjectId(mainOpPlanId) })
      .exec();
  }

  async countCopiesByMainOpIds(
    mainOpPlanIds: string[],
  ): Promise<Record<string, number>> {
    if (!mainOpPlanIds.length) {
      return {};
    }

    const objectIds = mainOpPlanIds.map((id) => new Types.ObjectId(id));
    const grouped = await this.operationPlanCopyModel
      .aggregate<{
        _id: Types.ObjectId;
        count: number;
      }>([
        { $match: { mainOpPlanId: { $in: objectIds } } },
        { $group: { _id: '$mainOpPlanId', count: { $sum: 1 } } },
      ])
      .exec();

    return grouped.reduce<Record<string, number>>((acc, entry) => {
      acc[entry._id.toString()] = entry.count;
      return acc;
    }, {});
  }

  async getCopiesByDocumentId(
    documentId: string,
  ): Promise<OperationPlanCopy[]> {
    return (await this.operationPlanCopyModel
      .find({
        mainOpPlanId: new Types.ObjectId(documentId),
      })
      .lean()
      .exec()) as unknown as OperationPlanCopy[];
  }
}
