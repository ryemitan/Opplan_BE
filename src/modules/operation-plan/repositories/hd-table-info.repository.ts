import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { HdExternalActivityModel } from '@common/database/models/hd-external-activities.model';
import { HdItemsDataModel } from '@common/database/models/hd-items-data.model';
import { HdOtherActivitiesModel } from '@common/database/models/hd-other-activities.model';
import { HdTopInfoModel } from '@common/database/models/hd-top-info.model';
import { HdTotalActivitiesModel } from '@common/database/models/hd-total-activities.model';
import { HdTableInfoModel } from '@common/database/models/hd-table-info.model';

@Injectable()
export class HdTableInfoRepository extends PostgresAbstractRepository<HdTableInfoModel> {
  constructor(
    @InjectModel(HdTableInfoModel)
    private readonly _model: typeof HdTableInfoModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.hd_table_info(year,
                                                                  status,
                                                                  tier_1,
                                                                  tier_25,
                                                                  tier_2,
                                                                  tier_3,
                                                                  tier_id,
                                                                  type,
                                                                  email,
                                                                  department_id,
                                                                  department_name,
                                                                  description,
                                                                  target_date)
                                 with main_data as (SELECT d.year,
                                                           d.status,
                                                           d.tier_1,
                                                           d.tier_25,
                                                           d.tier_2,
                                                           d.tier_3,
                                                           d.tier_id,
                                                           d.step_status,
                                                           d.step_name,
                                                           unnest(d.manpower_ids) as user_id,
                                                           d.department_id,
                                                           d.target_date
                                                    FROM dashboard_data d
                                                    where d.target_date < current_date
                                                      and d.target_date is not null
                                                      and d.step_status != 'complete'),
                                      users_data as (SELECT DISTINCT email                 as hd_email,
                                                                     unnest(department_id) AS department_id
                                                     FROM user_role_assignment
                                                     WHERE role IN (
                                                                    'department_administrator',
                                                                    'head_of_department_or_management_unit',
                                                                    'personal_assistant'
                                                         )),
                                      depart_users as (select ud.hd_email,
                                                              ud.department_id,
                                                              array_agg(u.user_id) as dep_user_ids
                                                       from users_data ud
                                                                join user_role_assignment u on ud.department_id = ANY (u.department_id)
                                                       where u.role = 'standard_user'
                                                       group by 1, 2
                                                       order by 2, 1),
                                      total_act as (select m.year,
                                                           m.tier_1,
                                                           m.tier_25,
                                                           m.tier_2,
                                                           m.tier_3,
                                                           m.tier_id,
                                                           m.status,
                                                           m.department_id,
                                                           u.hd_email                  as email,
                                                           d."shortName"               as department_name,
                                                           COALESCE(m.step_name, 'NA') as description,
                                                           m.target_date::date         as target_date,
                                                           'Internal'                  as type
                                                    from main_data m
                                                             join department d on d.id = m.department_id
                                                             JOIN depart_users u
                                                                  ON m.department_id = u.department_id),
                                      ext_act as (select m.year,
                                                         m.tier_1,
                                                         m.tier_25,
                                                         m.tier_2,
                                                         m.tier_3,
                                                         m.tier_id,
                                                         m.status,
                                                         u.department_id,
                                                         u.hd_email                  as email,
                                                         d."shortName"               as department_name,
                                                         COALESCE(m.step_name, 'NA') as description,
                                                         m.target_date::date         as target_date,
                                                         'External'                  as type
                                                  from main_data m
                                                           join department d on d.id = m.department_id
                                                           JOIN depart_users u
                                                                ON m.user_id = ANY (u.dep_user_ids) and
                                                                   (m.department_id != u.department_id or m.department_id is null))
                                 select year,
                                        status,
                                        tier_1,
                                        tier_25,
                                        tier_2,
                                        tier_3,
                                        tier_id,
                                        type,
                                        email,
                                        department_id,
                                        department_name,
                                        description,
                                        target_date
                                 from total_act
                                 union all
                                 select year,
                                        status,
                                        tier_1,
                                        tier_25,
                                        tier_2,
                                        tier_3,
                                        tier_id,
                                        type,
                                        email,
                                        department_id,
                                        department_name,
                                        description,
                                        target_date
                                 from ext_act`);
  }
}
