import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';

@Injectable()
export class OperationalPlanReviewRepository extends PostgresAbstractRepository<OperationalPlanReview> {
  constructor(
    @InjectModel(OperationalPlanReview)
    private readonly operationalPlanReviewModel: typeof OperationalPlanReview,
  ) {
    super(operationalPlanReviewModel);
  }

  async findByDocumentId(documentId: string): Promise<OperationalPlanReview> {
    return this.operationalPlanReviewModel.findOne({
      where: {
        documentId,
      },
    });
  }
}
