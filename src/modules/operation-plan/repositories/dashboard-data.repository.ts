import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { DashboardDataModel } from '@common/database/models/dashboard-data.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';

@Injectable()
export class DashboardDataRepository extends PostgresAbstractRepository<DashboardDataModel> {
  constructor(
    @InjectModel(DashboardDataModel)
    private readonly dashboardDataModel: typeof DashboardDataModel,
  ) {
    super(dashboardDataModel);
  }

  async clearCollection() {
    return this.dashboardDataModel.truncate();
  }
}
