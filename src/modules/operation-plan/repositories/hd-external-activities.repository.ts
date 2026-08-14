import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { HdExternalActivityModel } from '@common/database/models/hd-external-activities.model';

@Injectable()
export class HdExternalActivitiesRepository extends PostgresAbstractRepository<HdExternalActivityModel> {
  constructor(
    @InjectModel(HdExternalActivityModel)
    private readonly _model: typeof HdExternalActivityModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize
      .query(`insert into public.hd_external_activities("year",
                                                        status,
                                                        tier_1,
                                                        tier_25,
                                                        tier_2,
                                                        tier_3,
                                                        tier_id,
                                                        email,
                                                        department_id,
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
                   users_data as (SELECT DISTINCT email as hd_email, unnest(department_id) AS department_id
                                  FROM user_role_assignment
                                  WHERE role IN (
                                                 'department_administrator',
                                                 'head_of_department_or_management_unit',
                                                 'personal_assistant'
                                      )),
                   depart_users as (select ud.hd_email, ud.department_id, array_agg(u.user_id) as dep_user_ids
                                    from users_data ud
                                             join user_role_assignment u on ud.department_id = ANY (u.department_id)
                                    where u.role = 'standard_user'
                                    group by 1, 2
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
                                             u.hd_email      as email,
                                             u.department_id as main_department_id,
                                             m.department_id,
                                             m.division_id
                                      FROM main_data m
                                               JOIN depart_users u
                                                    ON m.user_id = ANY (u.dep_user_ids) and
                                                       (m.department_id != u.department_id or m.department_id is null)),
                   selected_units as (select year,
                                             email,
                                             array_agg(DISTINCT division_id)   as div_ids,
                                             array_agg(DISTINCT department_id) as dep_ids
                                      from external_tasks
                                      group by 1, 2),
                   total_count as (SELECT m.year,
                                          u.email,
                                          array_agg(m.department_id)       as dep_ids,
                                          array_agg(m.division_id)         as div_ids,
                                          count(distinct m.subactivity_id) as total_count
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
