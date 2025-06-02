import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { Sequelize } from 'sequelize-typescript';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';
import { MdOtherActivitiesModel } from '@common/database/models/md-other-activities.model';
import { MdTotalActivitiesModel } from '@common/database/models/md-total-activities.model';
import { MdItemsDataModel } from '@common/database/models/md-items-data.model';

@Injectable()
export class MdItemsDataRepository extends PostgresAbstractRepository<MdItemsDataModel> {
  constructor(
    @InjectModel(MdItemsDataModel)
    private readonly _model: typeof MdItemsDataModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.md_items_data(year,
                                                                  status,
                                                                  tier_1,
                                                                  tier_175,
                                                                  tier_2,
                                                                  tier_3,
                                                                  email,
                                                                  department_id,
                                                                  division_id,
                                                                  type,
                                                                  activities_status,
                                                                  percentage_status)
                                 with main_data as (select *
                                                    from dashboard_items_data)
                                 SELECT m.year,
                                        m.status,
                                        m.tier_1,
                                        m.tier_175,
                                        m.tier_2,
                                        m.tier_3,
                                        u.email,
                                        m.department_id,
                                        m.division_id,
                                        m.type,
                                        case
                                            when m.object_status = 'complete'
                                                then 'Completed'
                                            else 'Total'
                                            end as activities_status,
                                        ROUND(
                                                100.0
                                                    / NULLIF(
                                                                COUNT(*) OVER (PARTITION BY m.division_id, m.year, u.email, m.type),
                                                                0),
                                                4
                                        )       AS percentage_status
                                 from main_data m
                                          join user_div_dep_assignment u
                                               on (u.department_id = m.department_id or u.division_id = m.division_id)`);
  }
}
