import { Model } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { DashboardItemsData } from '@common/database/schemas/dashboard-items-data.schema';

@Injectable()
export class DashboardItemsDataRepository extends MongoAbstractRepository<DashboardItemsData> {
  constructor(
    @InjectModel(DashboardItemsData.name)
    private readonly dashboardItemsDataModel: Model<DashboardItemsData>,
  ) {
    super(dashboardItemsDataModel);
  }

  async bulkCreate(data: DashboardItemsData[]) {
    return this.dashboardItemsDataModel.create(data);
  }

  async clearCollection() {
    return this.dashboardItemsDataModel.deleteMany();
  }
}
