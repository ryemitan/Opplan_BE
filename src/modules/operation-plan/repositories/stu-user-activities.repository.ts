import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { Sequelize } from 'sequelize-typescript';

@Injectable()
export class StuUserActivitiesRepository extends PostgresAbstractRepository<StuUserActivitiesModel> {
  constructor(
    @InjectModel(StuUserActivitiesModel)
    private readonly _model: typeof StuUserActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  // https://github.com/africanexportimportbank/operation-plan-superset/blob/staging/backup/queries/st.user/STU%20User%20Activities.sql
  async fillData() {
    return this.sequelize.query(`insert into public.stu_user_activities (year,
                                                                         tier_1,
                                                                         tier_25,
                                                                         tier_2,
                                                                         tier_3,
                                                                         tier_id,
                                                                         email,
                                                                         step_status,
                                                                         total_count)
                                 WITH main_data AS (SELECT *
                                                    FROM dashboard_data),
                                      users_data AS (SELECT DISTINCT user_id, email, department_id, division_id
                                                     FROM user_role_assignment
                                                     WHERE role = 'standard_user'),
                                      all_user_activities AS (SELECT m.id AS subactivity_id,
                                                                     u.email,
                                                                     m.year,
                                                                     m.division_id,
                                                                     m.department_id,
                                                                     m.tier_1,
                                                                     m.tier_25,
                                                                     m.tier_2,
                                                                     m.tier_3,
                                                                     m.tier_id,
                                                                     m.step_status
                                                              FROM main_data m
                                                                       JOIN users_data u
                                                                            ON u.user_id = ANY (m.manpower_ids)),
                                      selected_units as (select year,
                                                                email,
                                                                array_agg(DISTINCT department_id) as dep_ids,
                                                                array_agg(DISTINCT division_id)   as div_ids
                                                         from all_user_activities
                                                         group by 1, 2),
                                      total_data as (SELECT m.year,
                                                            u.email,
                                                            u.dep_ids,
                                                            u.div_ids,
                                                            count(distinct m.id) as total_count
                                                     FROM main_data m
                                                              JOIN selected_units u
                                                                   ON (m.department_id = ANY (u.dep_ids)
                                                                       or m.division_id = ANY (u.div_ids)
                                                                       )
                                                     group by 1, 2, 3, 4)
                                 select a.year,
                                        a.tier_1,
                                        a.tier_25,
                                        a.tier_2,
                                        a.tier_3,
                                        a.tier_id,
                                        a.email,
                                        CASE
                                            WHEN a.step_status = 'complete' THEN 'Total Subactivities Completed'
                                            ELSE 'Total Subactivities Assigned'
                                            END AS step_status,
                                        t.total_count
                                 from all_user_activities a
                                          join total_data t on a.year = t.year
                                     and a.email = t.email
                                     and (
                                                                   a.department_id = any (t.dep_ids)
                                                                       or a.division_id = any (t.div_ids)
                                                                   )`);
  }
}
