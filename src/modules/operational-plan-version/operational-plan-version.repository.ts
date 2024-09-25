import { Model } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { OperationalPlanVersion } from '@common/database/schemas/operation-plan-version.schema';

@Injectable()
export class OperationalPlanVersionRepository extends MongoAbstractRepository<OperationalPlanVersion> {
  constructor(
    @InjectModel(OperationalPlanVersion.name)
    private readonly operationalPlanVersionModel: Model<OperationalPlanVersion>,
  ) {
    super(operationalPlanVersionModel);
  }

  async findPreviousVersionByDocumentId(documentId: string) {
    return this.operationalPlanVersionModel
      .findOne({
        documentId,
      })
      .sort({ createdAt: -1 })
      .exec();
  }
}
