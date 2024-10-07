import { Model } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { DashboardData } from '@common/database/schemas/dashboard-data.schema';

@Injectable()
export class DashboardDataRepository extends MongoAbstractRepository<DashboardData> {
  constructor(
    @InjectModel(DashboardData.name)
    private readonly dashboardDataModel: Model<DashboardData>,
  ) {
    super(dashboardDataModel);
  }

  async bulkCreate(data: DashboardData[]) {
    return this.dashboardDataModel.create(data);
  }

  async clearCollection() {
    return this.dashboardDataModel.deleteMany();
  }
}
