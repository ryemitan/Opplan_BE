import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { HdExternalActivityModel } from '@common/database/models/hd-external-activities.model';
import { HdItemsDataModel } from '@common/database/models/hd-items-data.model';
import { HdOtherActivitiesModel } from '@common/database/models/hd-other-activities.model';
import { HdTopInfoModel } from '@common/database/models/hd-top-info.model';
import { HdTotalActivitiesModel } from '@common/database/models/hd-total-activities.model';

@Injectable()
export class HdTotalActivitiesRepository extends PostgresAbstractRepository<HdTotalActivitiesModel> {
  constructor(
    @InjectModel(HdTotalActivitiesModel)
    private readonly _model: typeof HdTotalActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.hd_total_activities("year",
                                                                        status,
                                                                        tier_1,
                                                                        tier_25,
                                                                        tier_2,
                                                                        tier_3,
                                                                        tier_id,
                                                                        email,
                                                                        department_id,
                                                                        step_status)
                                 with main_data as (select *
                                                    from dashboard_data
                                                    where department_id is not Null
                                                       or entity_type = 'Department'),
                                      users_data as (SELECT DISTINCT email, department_id
                                                     FROM user_role_assignment
                                                     WHERE role in
                                                           ('department_administrator',
                                                            'head_of_department_or_management_unit',
                                                            'personal_assistant'
                                                               ))
                                 SELECT m.year,
                                        m.status,
                                        m.tier_1,
                                        m.tier_25,
                                        m.tier_2,
                                        m.tier_3,
                                        m.tier_id,
                                        u.email,
                                        m.department_id,
                                        case
                                            when m.step_status = 'complete'
                                                then 'Total Subactivities Completed'
                                            else 'Total Subactivities Assigned'
                                            end as step_status
                                 from main_data m
                                          join users_data u on m.department_id = any (u.department_id)
                                 order by u.email, m.step_status`);
  }
}
