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
    return this.sequelize.query(`insert into stu_user_activities (id,
                                                                  year,
                                                                  status,
                                                                  tier_1,
                                                                  tier_175,
                                                                  tier_2,
                                                                  tier_3,
                                                                  email,
                                                                  percentage,
                                                                  total_count,
                                                                  percentage_status,
                                                                  step_status) (WITH main_data AS (select *
                                                                                                   from dashboard_data),
                                                                                     users_data
                                                                                         AS (SELECT DISTINCT user_id, email, entity_id, entity_type
                                                                                             from user_role_assignment
                                                                                             WHERE role = 'standard_user'),
                                                                                     total_internal as (SELECT m.year,
                                                                                                               m.department_id,
                                                                                                               m.division_id,
                                                                                                               COUNT(DISTINCT m.id) AS internal_count
                                                                                                        FROM main_data m
                                                                                                                 JOIN users_data u
                                                                                                                      on u.user_id = ANY (m.manpower_ids) and m.entity_id = u.entity_id
                                                                                                        group by 1, 2, 3),
                                                                                     total_external as (SELECT m.year,
                                                                                                               m.department_id,
                                                                                                               m.division_id,
                                                                                                               COUNT(DISTINCT m.id) AS external_count
                                                                                                        from main_data m
                                                                                                                 join (select DISTINCT m.entity_id, m.entity_type
                                                                                                                       FROM main_data m
                                                                                                                                JOIN users_data u
                                                                                                                                     ON u.user_id = ANY
                                                                                                                                        (m.manpower_ids) and
                                                                                                                                        (
                                                                                                                                            m.entity_id !=
                                                                                                                                            u.entity_id or
                                                                                                                                            m.entity_type !=
                                                                                                                                            u.entity_type
                                                                                                                                            )) as tt
                                                                                                                      on tt.entity_id = m.entity_id and tt.entity_type = m.entity_type
                                                                                                        group by 1, 2, 3)
                                                                                SELECT m.id,
                                                                                       m.year,
                                                                                       m.status,
                                                                                       m.tier_1,
                                                                                       m.tier_175,
                                                                                       m.tier_2,
                                                                                       m.tier_3,
                                                                                       u.email,
                                                                                       CASE
                                                                                           WHEN COALESCE(ti.internal_count, 0) + COALESCE(te.external_count, 0) = 0
                                                                                               THEN 0
                                                                                           ELSE ROUND(
                                                                                                   COUNT(DISTINCT m.id) *
                                                                                                   100.00 /
                                                                                                   (COALESCE(ti.internal_count, 0) + COALESCE(te.external_count, 0)),
                                                                                                   4)
                                                                                           END                                                         AS percentage,
                                                                                       COALESCE(ti.internal_count, 0) + COALESCE(te.external_count, 0) AS total_count,
                                                                                       round(COUNT(DISTINCT m.id) *
                                                                                             100.00 / NULLIF(
                                                                                                             SUM(COUNT(DISTINCT m.id)) OVER (PARTITION BY m.year, u.email),
                                                                                                             0),
                                                                                             4)                                                        AS percentage_status,
                                                                                       CASE
                                                                                           WHEN m.step_status = 'complete'
                                                                                               THEN 'Total Subactivities Completed'
                                                                                           ELSE 'Total Subactivities Assigned'
                                                                                           END                                                         AS step_status
                                                                                FROM main_data m
                                                                                         JOIN users_data u ON u.user_id = ANY (m.manpower_ids)
                                                                                         left join total_internal ti
                                                                                                   on m.year =
                                                                                                      ti.year and
                                                                                                      m.department_id =
                                                                                                      ti.department_id and
                                                                                                      m.division_id =
                                                                                                      ti.division_id
                                                                                         left join total_external te
                                                                                                   on m.year =
                                                                                                      te.year and
                                                                                                      m.department_id =
                                                                                                      te.department_id and
                                                                                                      m.division_id =
                                                                                                      te.division_id
                                                                                         LEFT JOIN user_activities ua
                                                                                                   ON ua.activity_id =
                                                                                                      m.subactivity_id
                                                                                                       and
                                                                                                      m.department_id =
                                                                                                      ua.department_id and
                                                                                                      m.division_id =
                                                                                                      ua.division_id
                                                                                GROUP by 1, 2, 3, 4, 5, 6, 7, 8,
                                                                                         ti.internal_count,
                                                                                         te.external_count,
                                                                                         m.step_status
                                                                                order by u.email, m.step_status);`);
  }
}
