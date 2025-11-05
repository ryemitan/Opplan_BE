import { Injectable } from '@nestjs/common';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { DataChangeRequest } from '@common/database/schemas/data-change-request.schema';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

@Injectable()
export class DataChangeRequestRepository extends MongoAbstractRepository<DataChangeRequest> {
  constructor(
    @InjectModel(DataChangeRequest.name)
    private readonly dataChangeRequestModel: Model<DataChangeRequest>,
  ) {
    super(dataChangeRequestModel);
  }

  async exists(key: string): Promise<boolean> {
    const doc = await this.dataChangeRequestModel.findOne({ key });
    return !!doc;
  }

  async markAsDone(key: string): Promise<void> {
    await this.dataChangeRequestModel.updateOne(
      { key },
      { key },
      { upsert: true },
    );
  }
}
