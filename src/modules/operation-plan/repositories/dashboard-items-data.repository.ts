import { Injectable } from '@nestjs/common';
import { InjectModel } from "@nestjs/sequelize";
import { PostgresAbstractRepository } from "@common/helpers/postgres-abstract.repository";
import { DashboardItemsDataModel } from "@common/database/models/dashboard-data-items.model";

@Injectable()
export class DashboardItemsDataRepository extends PostgresAbstractRepository<DashboardItemsDataModel> {
  constructor(
    @InjectModel(DashboardItemsDataModel)
    private readonly dashboardItemsDataModel: typeof DashboardItemsDataModel,
  ) {
    super(dashboardItemsDataModel);
  }

  async clearCollection() {
    return this.dashboardItemsDataModel.truncate();
  }
}
