import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { Sequelize } from 'sequelize-typescript';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';

@Injectable()
export class MdExternalActivitiesRepository extends PostgresAbstractRepository<MdExternalActivitiesModel> {
  constructor(
    @InjectModel(MdExternalActivitiesModel)
    private readonly _model: typeof MdExternalActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.md_external_activities(year,
                                                                           status,
                                                                           tier_1,
                                                                           tier_25,
                                                                           tier_2,
                                                                           tier_3,
                                                                           tier_id,
                                                                           email,
                                                                           department_id,
                                                                           division_id,
                                                                           total_count,
                                                                           step_status)
                                 WITH main_data AS (SELECT d.id::uuid             as subactivity_id,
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
                                                               end                as division_id
                                                    FROM dashboard_data d),
                                      users_data as (select email                 as md_email,
                                                            division_id,
                                                            unnest(department_id) AS department_id
                                                     from user_div_dep_assignment),
                                      div_users as (select ud.md_email,
                                                           ud.division_id,
                                                           unnest(u.department_id)       as department_id,
                                                           array_agg(distinct u.user_id) as div_user_ids
                                                    from users_data ud
                                                             join user_role_assignment u on
                                                        ud.division_id = any (u.division_id) or
                                                        ud.department_id = ANY (u.department_id)
                                                    where u.role = 'standard_user'
                                                    group by 1, 2, 3
                                                    order by 2, 1),
                                      external_tasks AS (SELECT m.subactivity_id,
                                                                m.year,
                                                                m.status,
                                                                m.tier_1,
                                                                m.tier_25,
                                                                m.tier_2,
                                                                m.tier_3,
                                                                m.tier_id,
                                                                m.step_status,
                                                                m.user_id,
                                                                u.md_email      as email,
                                                                u.division_id   as main_division_id,
                                                                u.department_id as main_department_id,
                                                                m.department_id,
                                                                m.division_id
                                                         FROM main_data m
                                                                  JOIN div_users u
                                                                       ON m.user_id = ANY (u.div_user_ids) and
                                                                          (m.department_id != u.department_id or m.division_id != u.division_id)),
                                      selected_units as (select year,
                                                                email,
                                                                array_agg(DISTINCT division_id)   as div_ids,
                                                                array_agg(DISTINCT department_id) as dep_ids
                                                         from external_tasks
                                                         group by 1, 2),
                                      total_count as (SELECT m.year,
                                                             u.email,
                                                             array_agg(distinct m.department_id) as dep_ids,
                                                             array_agg(distinct m.division_id)   as div_ids,
                                                             count(distinct m.subactivity_id)    as total_count
                                                      FROM main_data m
                                                               JOIN selected_units u
                                                                    ON (m.department_id = ANY (u.dep_ids)
                                                                        or m.division_id = ANY (u.div_ids)
                                                                        )
                                                      group by 1, 2)
                                 select i.year,
                                        i.status,
                                        i.tier_1,
                                        i.tier_25,
                                        i.tier_2,
                                        i.tier_3,
                                        i.tier_id,
                                        i.email,
                                        i.main_department_id as department_id,
                                        i.main_division_id   as division_id,
                                        t.total_count,
                                        CASE
                                            WHEN i.step_status = 'complete' THEN 'External Subactivities Completed'
                                            ELSE 'External Subactivities Assigned'
                                            END              AS step_status
                                 from external_tasks i
                                          join total_count t on i.year = t.year
                                     and i.email = t.email
                                     and (
                                                                    i.department_id = any (t.dep_ids)
                                                                        or i.division_id = any (t.div_ids)
                                                                    )`);
  }
}
