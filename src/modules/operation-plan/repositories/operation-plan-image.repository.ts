import { Model } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { OperationPlanImage } from '@common/database/schemas/operation-plan-image.schema';

@Injectable()
export class OperationPlanImageRepository extends MongoAbstractRepository<OperationPlanImage> {
  constructor(
    @InjectModel(OperationPlanImage.name)
    private readonly operationPlanImageModel: Model<OperationPlanImage>,
  ) {
    super(operationPlanImageModel);
  }

  async findAllImagesToRemove(operationPlanId: string, imageUrls: string[]) {
    return this.operationPlanImageModel
      .find({
        operationPlanId,
        url: { $nin: imageUrls },
      })
      .lean()
      .exec();
  }

  async removeOPImages(operationPlanIds: string[]) {
    const filter = {
      operationPlanId: { $in: operationPlanIds },
    };

    const imagesToDelete = await this.operationPlanImageModel.find(filter);
    await this.operationPlanImageModel.deleteMany(filter);

    return imagesToDelete;
  }
}
