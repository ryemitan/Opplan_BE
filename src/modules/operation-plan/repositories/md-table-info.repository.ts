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
                                                                  tier_25,
                                                                  tier_2,
                                                                  tier_3,
                                                                  tier_id,
                                                                  email,
                                                                  step_name,
                                                                  target_date,
                                                                  division_id,
                                                                  department_id,
                                                                  department_name,
                                                                  division_name,
                                                                  step_status)
                                 with main_data as (select d.id::uuid             as subactivity_id,
                                                           d.year,
                                                           d.status,
                                                           d.tier_1,
                                                           d.tier_25,
                                                           d.tier_2,
                                                           d.tier_3,
                                                           d.tier_id,
                                                           d.step_status,
                                                           unnest(d.manpower_ids) as user_id,
                                                           d.department_id,
                                                           case
                                                               when d.department_id is null
                                                                   then d.division_id
                                                               else null
                                                               end                as division_id,
                                                           d.target_date,
                                                           d.step_name
                                                    FROM dashboard_data d
                                                    where d.target_date < current_date
                                                      and d.target_date is not null
                                                      and d.step_status != 'complete'),
                                      users_data as (select email                 as md_email,
                                                            division_id,
                                                            unnest(department_id) AS department_id
                                                     from user_div_dep_assignment),
                                      div_users as (select ud.md_email,
                                                           ud.division_id,
                                                           dv."shortName"                as division_name,
                                                           unnest(u.department_id)       as department_id,
                                                           dp."shortName"                as department_name,
                                                           array_agg(distinct u.user_id) as div_user_ids
                                                    from users_data ud
                                                             join user_role_assignment u on
                                                        ud.division_id = any (u.division_id) or
                                                        ud.department_id = ANY (u.department_id)
                                                             join division dv on dv.id = ud.division_id
                                                             left join department dp on dp.id = any (u.department_id)
                                                    where u.role = 'standard_user'
                                                    group by 1, 2, 3, 4, 5
                                                    order by 2, 1),
                                      total_act as (SELECT distinct m.subactivity_id,
                                                                    m.year,
                                                                    m.status,
                                                                    m.tier_1,
                                                                    m.tier_25,
                                                                    m.tier_2,
                                                                    m.tier_3,
                                                                    m.tier_id,
                                                                    u.md_email as email,
                                                                    m.step_name,
                                                                    m.target_date,
                                                                    u.division_id,
                                                                    case
                                                                        when m.department_id is not null
                                                                            then u.department_id
                                                                        end    as department_id,
                                                                    case
                                                                        when m.department_id is not null
                                                                            then u.department_name
                                                                        end    as department_name,
                                                                    u.division_name,
                                                                    'Internal' as step_status
                                                    from main_data m
                                                             join div_users u
                                                                  on (m.department_id = u.department_id or u.division_id = m.division_id)),
                                      ext_act as (select m.subactivity_id,
                                                         m.year,
                                                         m.status,
                                                         m.tier_1,
                                                         m.tier_25,
                                                         m.tier_2,
                                                         m.tier_3,
                                                         m.tier_id,
                                                         u.md_email as email,
                                                         m.step_name,
                                                         m.target_date,
                                                         u.division_id,
                                                         case
                                                             when m.department_id is not null
                                                                 then u.department_id
                                                             end    as department_id,
                                                         case
                                                             when m.department_id is not null
                                                                 then u.department_name
                                                             end    as department_name,
                                                         u.division_name,
                                                         'External' AS step_status
                                                  from main_data m
                                                           JOIN div_users u
                                                                ON m.user_id = ANY (u.div_user_ids) and
                                                                   (m.department_id != u.department_id or m.division_id != u.division_id))
                                 select t.year,
                                        t.status,
                                        t.tier_1,
                                        t.tier_25,
                                        t.tier_2,
                                        t.tier_3,
                                        t.tier_id,
                                        t.email,
                                        t.step_name,
                                        t.target_date,
                                        t.division_id,
                                        t.department_id,
                                        t.department_name,
                                        t.division_name,
                                        t.step_status
                                 from total_act t
                                 union all
                                 select e.year,
                                        e.status,
                                        e.tier_1,
                                        e.tier_25,
                                        e.tier_2,
                                        e.tier_3,
                                        e.tier_id,
                                        e.email,
                                        e.step_name,
                                        e.target_date,
                                        e.division_id,
                                        e.department_id,
                                        e.department_name,
                                        e.division_name,
                                        e.step_status
                                 from ext_act e`);
  }
}
