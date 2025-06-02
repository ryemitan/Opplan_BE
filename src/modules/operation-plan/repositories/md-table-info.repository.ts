import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { Sequelize } from 'sequelize-typescript';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';
import { MdOtherActivitiesModel } from '@common/database/models/md-other-activities.model';
import { MdTotalActivitiesModel } from '@common/database/models/md-total-activities.model';
import { MdTableInfoModel } from '@common/database/models/md-table-info.model';

@Injectable()
export class MdTableInfoRepository extends PostgresAbstractRepository<MdTableInfoModel> {
  constructor(
    @InjectModel(MdTableInfoModel)
    private readonly _model: typeof MdTableInfoModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.md_table_info(year,
                                                                  status,
                                                                  tier_1,
                                                                  tier_175,
                                                                  tier_2,
                                                                  tier_3,
                                                                  email,
                                                                  step_name,
                                                                  target_date,
                                                                  division_id,
                                                                  department_id,
                                                                  department_name,
                                                                  division_name,
                                                                  step_status,
                                                                  rank)
                                 with main_data as (select *
                                                    from dashboard_data),
                                      users_data AS (select distinct u.user_id,
                                                                     ud.email,
                                                                     case
                                                                         when u.entity_type = 'Department'
                                                                             then u.entity_id
                                                                         else null
                                                                         end as department_id,
                                                                     case
                                                                         when u.entity_type = 'Division'
                                                                             then u.entity_id
                                                                         else null
                                                                         end as division_id,
                                                                     case
                                                                         when u.entity_type = 'Department'
                                                                             then u.name
                                                                         else null
                                                                         end as department_name,
                                                                     case
                                                                         when u.entity_type = 'Division'
                                                                             then u.name
                                                                         else null
                                                                         end as division_name
                                                     from user_role_assignment u
                                                              join (select distinct u.user_id, u.email, u.department_id, u.division_id
                                                                    from user_div_dep_assignment u) ud
                                                                   on (ud.division_id = u.entity_id and u.entity_type = 'Division')
                                                                       or
                                                                      (ud.department_id = u.entity_id and u.entity_type = 'Department')
                                                     WHERE u.role = 'standard_user'),
                                      total_act as (SELECT m.year,
                                                           m.status,
                                                           m.tier_1,
                                                           m.tier_175,
                                                           m.tier_2,
                                                           m.tier_3,
                                                           u.email,
                                                           m.step_name,
                                                           m.target_date,
                                                           u.division_id,
                                                           u.department_id,
                                                           u.department_name,
                                                           u.division_name,
                                                           'Internal'                                                      as step_status,
                                                           ROW_NUMBER()
                                                           OVER (PARTITION BY m.subactivity_id ORDER BY m.created_at DESC) AS rank
                                                    from main_data m
                                                             join user_div_dep_assignment u
                                                                  on (u.department_id = m.department_id or u.division_id = m.division_id)),
                                      ext_act as (select m.year,
                                                         m.status,
                                                         m.tier_1,
                                                         m.tier_175,
                                                         m.tier_2,
                                                         m.tier_3,
                                                         u.email,
                                                         m.step_name,
                                                         m.target_date,
                                                         u.division_id,
                                                         u.department_id,
                                                         u.department_name,
                                                         u.division_name,
                                                         'External'                                                      AS step_status,
                                                         ROW_NUMBER()
                                                         OVER (PARTITION BY m.subactivity_id ORDER BY m.created_at DESC) AS rank
                                                  from main_data m
                                                           join users_data u on u.user_id = any (m.manpower_ids)
                                                      and
                                                                                (m.department_id != u.department_id or m.division_id != u.division_id))
                                 select *
                                 from total_act
                                 union all
                                 select *
                                 from ext_act`);
  }
}
