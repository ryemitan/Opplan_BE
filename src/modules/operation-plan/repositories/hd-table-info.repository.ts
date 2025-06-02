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
                                                                  tier_175,
                                                                  tier_2,
                                                                  tier_3,
                                                                  type,
                                                                  email,
                                                                  department_id,
                                                                  department_name,
                                                                  description,
                                                                  target_date)
                                 with main_data as (SELECT *
                                                    from dashboard_data
                                                    where (department_id is not Null or entity_type = 'Department')
                                                      and target_date < current_date
                                                      and target_date is not null),
                                      users_data as (select distinct u.user_id,
                                                                     u.email,
                                                                     u.entity_id,
                                                                     u.entity_type,
                                                                     u.name as department_name
                                                     from user_role_assignment u
                                                     where u."role" in
                                                           ('department_administrator',
                                                            'head_of_department_or_management_unit',
                                                            'personal_assistant'
                                                               )
                                                       and u.entity_type_id = 1),
                                      depart_users
                                          as (select distinct u.user_id, u.email, ud.entity_id, ud.department_name
                                              from user_role_assignment u
                                                       join users_data ud on ud.entity_id = u.entity_id
                                                  and u.entity_type = ud.entity_type
                                              WHERE u.role = 'standard_user'),
                                      total_act as (select m.year,
                                                           m.tier_1,
                                                           m.tier_175,
                                                           m.tier_2,
                                                           m.tier_3,
                                                           m.status,
                                                           m.department_id,
                                                           u.email,
                                                           u.department_name,
                                                           COALESCE(m.step_name, 'NA') as description,
                                                           m.target_date::date         as target_date,
                                                           'Internal'                  as type
                                                    from main_data m
                                                             join users_data u
                                                                  on u.entity_id = m.department_id and u.user_id = ANY (m.manpower_ids)),
                                      ext_act as (select m.year,
                                                         m.tier_1,
                                                         m.tier_175,
                                                         m.tier_2,
                                                         m.tier_3,
                                                         m.status,
                                                         m.department_id,
                                                         u.email,
                                                         u.department_name,
                                                         COALESCE(m.step_name, 'NA') as description,
                                                         m.target_date::date         as target_date,
                                                         'External'                  as type
                                                  from main_data m
                                                           JOIN depart_users u ON u.user_id = ANY (m.manpower_ids)
                                                      and u.entity_id != m.department_id)
                                 select year,
                                        status,
                                        tier_1,
                                        tier_175,
                                        tier_2,
                                        tier_3,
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
                                        tier_175,
                                        tier_2,
                                        tier_3,
                                        type,
                                        email,
                                        department_id,
                                        department_name,
                                        description,
                                        target_date
                                 from ext_act`);
  }
}
