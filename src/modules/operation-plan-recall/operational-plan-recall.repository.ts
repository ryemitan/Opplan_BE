import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { OPRecall } from '@common/database/models/operation-plan-recall.model';
import { Transaction } from 'sequelize';
import { EOperationalPlanReviewStage } from '../operational-plan-review/enums/operational-plan-review-stage.enum';

@Injectable()
export class OPRecallRepository {
  constructor(
    @InjectModel(OPRecall)
    private opRecallModel: typeof OPRecall,
  ) {}

  async findRecall(
    documentId: number,
    version: string,
  ): Promise<OPRecall | null> {
    return this.opRecallModel.findOne({
      where: {
        documentId,
        version,
      },
    });
  }

  async updateIsRecalledStatus(
    documentId: number,
    version: string,
    isRecalled: boolean,
    transaction?: Transaction,
  ): Promise<void> {
    await this.opRecallModel.update(
      {
        isRecalled,
      },
      {
        where: { documentId, version },
        transaction,
      },
    );
  }

  async updateIsReviewStatus(
    documentId: number,
    version: string,
    recallFromStage: string,
    canBeRecalled: boolean = false,
    transaction?: Transaction,
  ): Promise<void> {
    await this.opRecallModel.update(
      {
        canBeRecalled,
        recallFromStage,
      },
      {
        where: { documentId, version },
        transaction,
      },
    );
  }

  async createRecall(
    documentId: number,
    version: string,
    recallFromStage: string,
    docunentOwner: string,
    transaction?: Transaction,
  ): Promise<OPRecall> {
    return this.opRecallModel.create(
      {
        documentId,
        version,
        isRecalled: false,
        recallFromStage,
        canBeRecalled: true,
        docunentOwner,
      },
      { transaction },
    );
  }

  async resetRecall(
    documentId: number,
    version: string,
    transaction?: Transaction,
  ): Promise<void> {
    await this.opRecallModel.update(
      {
        isRecalled: false,
        recallFromStage: '',
        canBeRecalled: true,
        documentOwner: '',
      },
      {
        where: { documentId, version },
        transaction,
      },
    );
  }
}
