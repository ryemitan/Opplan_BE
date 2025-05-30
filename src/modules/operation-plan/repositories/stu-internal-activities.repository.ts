import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { StuInternalActivitiesModel } from '@common/database/models/stu-internal-activities.model';
import { Sequelize } from 'sequelize-typescript';

@Injectable()
export class StuInternalActivitiesRepository extends PostgresAbstractRepository<StuInternalActivitiesModel> {
  constructor(
    @InjectModel(StuInternalActivitiesModel)
    private readonly _model: typeof StuInternalActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize
      .query(`insert into public.stu_internal_activities (year,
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
                                                                                                part_1
                                                                                                    AS (SELECT m.year,
                                                                                                               m.opplan_id,
                                                                                                               m.tier_1,
                                                                                                               m.tier_175,
                                                                                                               m.tier_2,
                                                                                                               m.tier_3,
                                                                                                               u.email,
                                                                                                               CASE
                                                                                                                   WHEN m.step_status = 'complete'
                                                                                                                       THEN 'Internal Subactivities Completed'
                                                                                                                   ELSE 'Internal Subactivities Assigned'
                                                                                                                   END  AS step_status,
                                                                                                               COUNT(*) AS activities_count
                                                                                                        FROM main_data m
                                                                                                                 JOIN users_data u
                                                                                                                      ON u.user_id = ANY (m.manpower_ids) and m.entity_id = u.entity_id
                                                                                                        GROUP BY 1, 2, 3, 4, 5, 6, 7, 8),
                                                                                                part_2
                                                                                                    as (select m.year,
                                                                                                               m.opplan_id,
                                                                                                               count(DISTINCT m.id) as total_count
                                                                                                        from main_data m
                                                                                                                 JOIN users_data u
                                                                                                                      ON u.user_id = ANY (m.manpower_ids) and m.entity_id = u.entity_id
                                                                                                        group by 1, 2)
                                                                                           SELECT p1.year,
                                                                                                  p1.tier_1,
                                                                                                  p1.tier_175,
                                                                                                  p1.tier_2,
                                                                                                  p1.tier_3,
                                                                                                  p1.email,
                                                                                                  ROUND(
                                                                                                          (COALESCE(p1.activities_count, 0) * 100.0) /
                                                                                                          COALESCE(p2.total_count, 0),
                                                                                                          2
                                                                                                  )                           AS percentage,
                                                                                                  COALESCE(p2.total_count, 0) AS total_count,
                                                                                                  ROUND(
                                                                                                          100.0 *
                                                                                                          p1.activities_count
                                                                                                              /
                                                                                                          COALESCE(SUM(
                                                                                                                   p1.activities_count)
                                                                                                                   OVER (PARTITION BY p1.year, p1.email, p1.step_status),
                                                                                                                   0),
                                                                                                          2
                                                                                                  )                           AS percentage_status,
                                                                                                  p1.step_status
                                                                                           FROM part_1 p1
                                                                                                    LEFT JOIN part_2 p2
                                                                                                              ON p1.opplan_id = p2.opplan_id)`);
  }
}
