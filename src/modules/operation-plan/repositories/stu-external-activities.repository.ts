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
                                                          step_status) (WITH main_data AS (select *
                                                                                           from dashboard_data),
                                                                             users_data AS (SELECT DISTINCT user_id,
                                                                                                            email,
                                                                                                            case
                                                                                                                when entity_type = 'Department'
                                                                                                                    then entity_id
                                                                                                                else null
                                                                                                                end as department_id,
                                                                                                            case
                                                                                                                when entity_type = 'Division'
                                                                                                                    then entity_id
                                                                                                                else null
                                                                                                                end as division_id
                                                                                            from user_role_assignment
                                                                                            WHERE role = 'standard_user'),
                                                                             part_1 AS (SELECT m.year,
                                                                                               m.department_id,
                                                                                               m.division_id,
                                                                                               m.tier_1,
                                                                                               m.tier_175,
                                                                                               m.tier_2,
                                                                                               m.tier_3,
                                                                                               u.email,
                                                                                               CASE
                                                                                                   WHEN m.step_status = 'complete'
                                                                                                       THEN 'External Subactivities Completed'
                                                                                                   ELSE 'External Subactivities Assigned'
                                                                                                   END  AS step_status,
                                                                                               COUNT(*) AS activities_count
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
                                                                                                    AND m.division_id !=
                                                                                                        u.division_id
                                                                                                )
                                                                                            )
                                                                                        GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, m.id),
                                                                             part_2
                                                                                 as (SELECT COUNT(DISTINCT m.id) AS total_count
                                                                                     from main_data m
                                                                                              join users_data u ON u.user_id = ANY (m.manpower_ids)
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
                                                                                                 AND m.division_id !=
                                                                                                     u.division_id
                                                                                             )
                                                                                         ))
                                                                        SELECT p1.year,
                                                                               p1.tier_1,
                                                                               p1.tier_175,
                                                                               p1.tier_2,
                                                                               p1.tier_3,
                                                                               p1.email,
                                                                               COALESCE(p1.activities_count, 0) as activities_count,
                                                                               COALESCE(p2.total_count, 0)      AS total_count,
                                                                               ROUND(
                                                                                       (COALESCE(p1.activities_count, 0) * 100.0) /
                                                                                       COALESCE(p2.total_count, 0),
                                                                                       2
                                                                               )                                AS percentage,
                                                                               ROUND(
                                                                                       100.0 * SUM(CASE
                                                                                                       WHEN p1.step_status = 'External Subactivities Completed'
                                                                                                           THEN p1.activities_count
                                                                                                       ELSE 0
                                                                                           END)
                                                                                               OVER (PARTITION BY p1.year, p1.email)
                                                                                           / COALESCE(
                                                                                                       SUM(p1.activities_count) OVER (PARTITION BY p1.year, p1.email),
                                                                                                       0),
                                                                                       2
                                                                               )                                AS percentage_status,
                                                                               p1.step_status
                                                                        FROM part_1 p1
                                                                                 cross JOIN part_2 p2)`);
  }
}
