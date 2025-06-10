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
                                                                         tier_175,
                                                                         tier_2,
                                                                         tier_3,
                                                                         email,
                                                                         percentage,
                                                                         total_count,
                                                                         percentage_status,
                                                                         step_status) (WITH main_data AS (SELECT *
                                                                                                          FROM dashboard_data),
                                                                                            users_data
                                                                                                AS (SELECT DISTINCT user_id, email, entity_id, entity_type
                                                                                                    FROM user_role_assignment
                                                                                                    WHERE role = 'standard_user'),
                                                                                            user_assigned
                                                                                                AS (SELECT m.id AS subactivity_id,
                                                                                                           u.email,
                                                                                                           m.year,
                                                                                                           m.department_id,
                                                                                                           m.division_id,
                                                                                                           m.tier_1,
                                                                                                           m.tier_175,
                                                                                                           m.tier_2,
                                                                                                           m.tier_3,
                                                                                                           m.step_status
                                                                                                    FROM main_data m
                                                                                                             JOIN users_data u ON u.user_id = ANY (m.manpower_ids)),
                                                                                            user_scope_subactivities
                                                                                                AS (SELECT DISTINCT m.id AS subactivity_id,
                                                                                                                    u.email,
                                                                                                                    m.year,
                                                                                                                    m.department_id,
                                                                                                                    m.division_id
                                                                                                    FROM main_data m
                                                                                                             JOIN users_data u
                                                                                                                  ON (
                                                                                                                      (u.entity_type = 'department' AND u.entity_id = m.department_id)
                                                                                                                          OR
                                                                                                                      (u.entity_type = 'division' AND u.entity_id = m.division_id)
                                                                                                                          OR
                                                                                                                      (u.user_id = ANY (m.manpower_ids))
                                                                                                                      )),
                                                                                            total_subactivities
                                                                                                AS (SELECT us.email,
                                                                                                           us.year,
                                                                                                           COUNT(DISTINCT us.subactivity_id) AS total_count
                                                                                                    FROM user_scope_subactivities us
                                                                                                    GROUP BY us.email, us.year),
                                                                                            assigned_subactivities
                                                                                                AS (select ua.subactivity_id,
                                                                                                           ua.email,
                                                                                                           ua.year,
                                                                                                           ua.step_status,
                                                                                                           ua.tier_1,
                                                                                                           ua.tier_2,
                                                                                                           ua.tier_175,
                                                                                                           ua.tier_3,
                                                                                                           COUNT(DISTINCT ua.subactivity_id) AS assigned_count
                                                                                                    FROM user_assigned ua
                                                                                                    GROUP BY 1, 2, 3, 4, 5, 6, 7, 8)
                                                                                       SELECT a.year,
                                                                                              a.tier_1,
                                                                                              a.tier_175,
                                                                                              a.tier_2,
                                                                                              a.tier_3,
                                                                                              a.email,
                                                                                              ROUND(
                                                                                                      COALESCE(a.assigned_count::decimal, 0) *
                                                                                                      100.0 /
                                                                                                      NULLIF(t.total_count, 0),
                                                                                                      2
                                                                                              )                          AS percentage,
                                                                                              COALESCE(t.total_count, 0) AS total_count,
                                                                                              ROUND(
                                                                                                      100.0 * SUM(CASE
                                                                                                                      WHEN a.step_status = 'complete'
                                                                                                                          THEN a.assigned_count
                                                                                                                      ELSE 0
                                                                                                          end
                                                                                                                 )
                                                                                                              OVER (PARTITION BY a.year, a.email)
                                                                                                          / NULLIF(
                                                                                                                      SUM(a.assigned_count) OVER (PARTITION BY a.year, a.email),
                                                                                                                      0),
                                                                                                      2
                                                                                              )                          AS percentage_status,
                                                                                              CASE
                                                                                                  WHEN a.step_status = 'complete'
                                                                                                      THEN 'Total Subactivities Completed'
                                                                                                  ELSE 'Total Subactivities Assigned'
                                                                                                  END                    AS step_status
                                                                                       FROM assigned_subactivities a
                                                                                                LEFT JOIN total_subactivities t
                                                                                                          ON t.email = a.email AND t.year = a.year
                                                                                       ORDER BY 1, 2, 3, 4, 5, 6, 7, 8, 10);`);
  }
}
