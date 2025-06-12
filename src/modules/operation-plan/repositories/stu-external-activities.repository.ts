import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { Sequelize } from 'sequelize-typescript';

@Injectable()
export class StuExternalActivitiesRepository extends PostgresAbstractRepository<StuExternalActivitiesModel> {
  constructor(
    @InjectModel(StuExternalActivitiesModel)
    private readonly _model: typeof StuExternalActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize
      .query(`insert into public.stu_external_activities (year,
                                                                             tier_1,
                                                                             tier_175,
                                                                             tier_2,
                                                                             tier_3,
                                                                             email,
                                                                             activities_count,
                                                                             total_count,
                                                                             percentage,
                                                                             percentage_status,
                                                                             step_status) (WITH main_data AS (SELECT *
                                                                                                              FROM dashboard_data),
                                                                                                users_data
                                                                                                    AS (SELECT DISTINCT user_id,
                                                                                                                        email,
                                                                                                                        CASE WHEN entity_type = 'Department' THEN entity_id END AS department_id,
                                                                                                                        CASE WHEN entity_type = 'Division' THEN entity_id END   AS division_id
                                                                                                        FROM user_role_assignment
                                                                                                        WHERE role = 'standard_user'),
                                                                                                external_assigned
                                                                                                    AS (SELECT m.id AS subactivity_id,
                                                                                                               m.year,
                                                                                                               m.department_id,
                                                                                                               m.division_id,
                                                                                                               m.tier_1,
                                                                                                               m.tier_175,
                                                                                                               m.tier_2,
                                                                                                               m.tier_3,
                                                                                                               u.email,
                                                                                                               m.step_status
                                                                                                        FROM main_data m
                                                                                                                 JOIN users_data u ON u.user_id = ANY (m.manpower_ids)
                                                                                                        where (
                                                                                                            NOT (
                                                                                                                u.division_id IS NOT DISTINCT FROM m.division_id
                                                                                                                    OR
                                                                                                                u.department_id IS NOT DISTINCT FROM m.department_id
                                                                                                                )
                                                                                                            )
                                                                                                           or (
                                                                                                            (
                                                                                                                m.department_id IS NOT NULL AND m.department_id != u.department_id
                                                                                                                )
                                                                                                                OR
                                                                                                            (
                                                                                                                m.department_id IS NULL
                                                                                                                    AND
                                                                                                                m.division_id IS NOT NULL
                                                                                                                    AND
                                                                                                                m.division_id !=
                                                                                                                u.division_id
                                                                                                                )
                                                                                                            )),
                                                                                                activities_count
                                                                                                    AS (SELECT year,
                                                                                                               department_id,
                                                                                                               division_id,
                                                                                                               email,
                                                                                                               tier_1,
                                                                                                               tier_175,
                                                                                                               tier_2,
                                                                                                               tier_3,
                                                                                                               CASE
                                                                                                                   WHEN step_status = 'complete'
                                                                                                                       THEN 'External Subactivities Completed'
                                                                                                                   ELSE 'External Subactivities Assigned'
                                                                                                                   END  AS step_status,
                                                                                                               COUNT(*) AS activities_count
                                                                                                        FROM external_assigned
                                                                                                        GROUP BY year,
                                                                                                                 department_id,
                                                                                                                 division_id,
                                                                                                                 email,
                                                                                                                 tier_1,
                                                                                                                 tier_175,
                                                                                                                 tier_2,
                                                                                                                 tier_3,
                                                                                                                 step_status),
                                                                                                total_external_scope
                                                                                                    AS (SELECT year,
                                                                                                               email,
                                                                                                               COUNT(DISTINCT subactivity_id) AS total_count
                                                                                                        FROM external_assigned
                                                                                                        GROUP BY year, email)
                                                                                           SELECT a.year,
                                                                                                  a.tier_1,
                                                                                                  a.tier_175,
                                                                                                  a.tier_2,
                                                                                                  a.tier_3,
                                                                                                  a.email,
                                                                                                  a.activities_count,
                                                                                                  COALESCE(t.total_count, 0) AS total_count,
                                                                                                  ROUND(
                                                                                                          COALESCE(a.activities_count, 0) *
                                                                                                          100.0 /
                                                                                                          NULLIF(t.total_count, 0),
                                                                                                          2
                                                                                                  )                          AS percentage,
                                                                                                  ROUND(
                                                                                                          100.0 *
                                                                                                          SUM(CASE
                                                                                                                  WHEN a.step_status = 'External Subactivities Completed'
                                                                                                                      THEN a.activities_count
                                                                                                                  ELSE 0
                                                                                                              END)
                                                                                                          OVER (PARTITION BY a.year, a.email)
                                                                                                              / NULLIF(
                                                                                                                          SUM(a.activities_count) OVER (PARTITION BY a.year, a.email),
                                                                                                                          0),
                                                                                                          2
                                                                                                  )                          AS percentage_status,
                                                                                                  a.step_status
                                                                                           FROM activities_count a
                                                                                                    LEFT JOIN total_external_scope t ON t.email = a.email AND t.year = a.year
                                                                                           ORDER BY a.year, a.email, a.step_status)`);
  }
}
