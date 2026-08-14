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
                                                                  tier_25,
                                                                  tier_2,
                                                                  tier_3,
                                                                  tier_id,
                                                                  email,
                                                                  department_id,
                                                                  division_id,
                                                                  division_name,
                                                                  department_name,
                                                                  type,
                                                                  activities_status)
                                 with main_data as (select *
                                                    from dashboard_items_data)
                                 select m.year,
                                        m.status,
                                        m.tier_1,
                                        m.tier_25,
                                        m.tier_2,
                                        m.tier_3,
                                        m.tier_id,
                                        u.email,
                                        m.department_id,
                                        m.division_id,
                                        d."shortName"  as division_name,
                                        dp."shortName" as department_name,
                                        m.type,
                                        case
                                            when m.object_status = 'complete'
                                                then 'Completed'
                                            else 'Total'
                                            end        as activities_status
                                 from main_data m
                                          join user_div_dep_assignment u
                                               on (m.department_id = any (u.department_id) or
                                                   m.division_id = u.division_id)
                                          join division d on d.id = u.division_id
                                          left join department dp on dp.id = m.department_id`);
  }
}
