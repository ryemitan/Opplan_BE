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
                                                                                                                   END              AS step_status,
                                                                                                               COUNT(DISTINCT m.id) AS activities_count
                                                                                                        FROM main_data m
                                                                                                                 JOIN users_data u ON u.user_id = ANY (m.manpower_ids)
                                                                                                                 JOIN user_activities ua
                                                                                                                      ON ua.activity_id =
                                                                                                                         m.subactivity_id
                                                                                                                          and
                                                                                                                         (ua.department_id != u.entity_id or ua.division_id != u.entity_id)
                                                                                                        GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9),
                                                                                                part_2
                                                                                                    as (SELECT m.year,
                                                                                                               m.department_id,
                                                                                                               m.division_id,
                                                                                                               COUNT(DISTINCT m.id) AS total_count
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
                                                                                           SELECT p1.year,
                                                                                                  p1.tier_1,
                                                                                                  p1.tier_175,
                                                                                                  p1.tier_2,
                                                                                                  p1.tier_3,
                                                                                                  p1.email,
                                                                                                  ROUND(
                                                                                                          (NULLIF(p1.activities_count, 0) * 100.0) /
                                                                                                          NULLIF(p2.total_count, 0),
                                                                                                          2
                                                                                                  )                         AS percentage,
                                                                                                  NULLIF(p2.total_count, 0) AS total_count,
                                                                                                  ROUND(
                                                                                                          100.0 *
                                                                                                          p1.activities_count
                                                                                                              / NULLIF(
                                                                                                                          SUM(
                                                                                                                          p1.activities_count)
                                                                                                                          OVER (PARTITION BY p1.year, p1.email, p1.step_status),
                                                                                                                          0),
                                                                                                          2
                                                                                                  )                         AS percentage_status,
                                                                                                  p1.step_status
                                                                                           FROM part_1 p1
                                                                                                    LEFT JOIN part_2 p2
                                                                                                              ON (p1.department_id = p2.department_id or p1.division_id = p2.division_id) and
                                                                                                                 p1."year" =
                                                                                                                 p2.year)`);
  }
}
