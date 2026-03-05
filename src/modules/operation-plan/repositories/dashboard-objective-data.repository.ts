import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { DashboardObjectiveDataModel } from '@common/database/models/dashboard-objective-data.model';

@Injectable()
export class DashboardObjectiveDataRepository extends PostgresAbstractRepository<DashboardObjectiveDataModel> {
  constructor(
    @InjectModel(DashboardObjectiveDataModel)
    private readonly dashboardObjectiveDataModel: typeof DashboardObjectiveDataModel,
  ) {
    super(dashboardObjectiveDataModel);
  }

  async clearCollection() {
    return this.dashboardObjectiveDataModel.truncate();
  }
}
