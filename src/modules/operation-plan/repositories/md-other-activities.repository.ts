import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { Sequelize } from 'sequelize-typescript';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';
import { MdOtherActivitiesModel } from '@common/database/models/md-other-activities.model';

@Injectable()
export class MdOtherActivitiesRepository extends PostgresAbstractRepository<MdOtherActivitiesModel> {
  constructor(
    @InjectModel(MdOtherActivitiesModel)
    private readonly _model: typeof MdOtherActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.md_other_activities(year,
                                                                        status,
                                                                        tier_1,
                                                                        tier_175,
                                                                        tier_2,
                                                                        tier_3,
                                                                        email,
                                                                        department_id,
                                                                        division_id,
                                                                        step_status,
                                                                        total_count)
                                 WITH main_data AS (SELECT d.id::uuid             as subactivity_id,
                                                           d.year,
                                                           d.status,
                                                           d.tier_1,
                                                           d.tier_175,
                                                           d.tier_2,
                                                           d.tier_3,
                                                           d.step_status,
                                                           unnest(d.manpower_ids) as user_id,
                                                           d.department_id,
                                                           d.division_id
                                                    FROM dashboard_data d),
                                      users_data as (select email                 as md_email,
                                                            division_id,
                                                            unnest(department_id) AS department_id
                                                     from user_div_dep_assignment),
                                      div_users as (select ud.md_email,
                                                           ud.division_id,
                                                           ud.department_id,
                                                           array_agg(u.user_id) as div_user_ids
                                                    from users_data ud
                                                             join user_role_assignment u on
                                                        ud.division_id = any (u.division_id) or
                                                        ud.department_id = ANY (u.department_id)
                                                    where u.role = 'standard_user'
                                                    group by 1, 2, 3
                                                    order by 2, 1),
                                      total_count as (SELECT m.year,
                                                             m.division_id,
                                                             m.department_id,
                                                             count(distinct m.subactivity_id) as total_count
                                                      FROM main_data m
                                                               JOIN div_users u
                                                                    on m.division_id = u.division_id or m.department_id = u.department_id
                                                      group by 1, 2, 3)
                                 SELECT distinct m.year,
                                                 m.status,
                                                 m.tier_1,
                                                 m.tier_175,
                                                 m.tier_2,
                                                 m.tier_3,
                                                 u.md_email as email,
                                                 m.department_id,
                                                 m.division_id,
                                                 CASE
                                                     WHEN m.step_status = 'complete'
                                                         THEN 'Other Subactivities Completed'
                                                     ELSE 'Other Subactivities Assigned'
                                                     END    AS step_status,
                                                 t.total_count
                                 FROM main_data m
                                          JOIN div_users u
                                               ON (m.division_id = u.division_id or m.department_id = u.department_id)
                                                   and m.user_id != ALL (u.div_user_ids)
                                          join total_count t on t.year = m.year
                                     and m.department_id = t.department_id`);
  }
}
