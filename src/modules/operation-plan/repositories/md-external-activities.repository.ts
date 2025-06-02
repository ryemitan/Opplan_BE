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
                                                                           tier_175,
                                                                           tier_2,
                                                                           tier_3,
                                                                           email,
                                                                           department_id,
                                                                           division_id,
                                                                           activities_count,
                                                                           total_count,
                                                                           percentage,
                                                                           step_status,
                                                                           percentage_status)
                                 with main_data as (select *
                                                    from dashboard_data),
                                      users_data as (select distinct u.user_id,
                                                                     ud.email,
                                                                     case
                                                                         when u.entity_type = 'Department'
                                                                             then u.entity_id
                                                                         else null
                                                                         end as department_id,
                                                                     case
                                                                         when u.entity_type = 'Division'
                                                                             then u.entity_id
                                                                         else null
                                                                         end as division_id
                                                     from user_role_assignment u
                                                              join (select distinct u.user_id, u.email, u.department_id, u.division_id
                                                                    from user_div_dep_assignment u) ud
                                                                   on (ud.division_id = u.entity_id and u.entity_type = 'Division')
                                                                       or
                                                                      (ud.department_id = u.entity_id and u.entity_type = 'Department')
                                                     WHERE u.role = 'standard_user'),
                                      total_activities AS (SELECT m.year,
                                                                  m.division_id,
                                                                  m.department_id,
                                                                  COUNT(distinct m.id) AS activities_count
                                                           FROM main_data m
                                                                    JOIN users_data u ON (
                                                               (u.department_id = m.department_id)
                                                                   OR
                                                               (u.division_id = m.division_id)
                                                               )
                                                           GROUP BY 1, 2, 3)
                                 SELECT m.year,
                                        m.status,
                                        m.tier_1,
                                        m.tier_175,
                                        m.tier_2,
                                        m.tier_3,
                                        u.email,
                                        u.department_id,
                                        u.division_id,
                                        count(*)            as activities_count,
                                        ta.activities_count AS total_count,
                                        CASE
                                            WHEN SUM(ta.activities_count) OVER (PARTITION BY m.year) = 0
                                                THEN 0
                                            ELSE
                                                (NULLIF(SUM(COUNT(DISTINCT m.id))
                                                        OVER (PARTITION BY m.year, u.department_id, u.division_id, u.email),
                                                        0) * 100.00)
                                                    / SUM(ta.activities_count)
                                                      OVER (PARTITION BY m.year, u.department_id, u.division_id)
                                            END             AS percentage,
                                        CASE
                                            WHEN m.step_status = 'complete'
                                                THEN 'External Subactivities Completed'
                                            ELSE 'External Subactivities Assigned'
                                            END             AS step_status,
                                        ROUND(
                                                100.0
                                                    / NULLIF(COUNT(*) OVER (PARTITION BY m.year, u.email), 0),
                                                4
                                        )                   AS percentage_status
                                 FROM main_data m
                                          JOIN users_data u
                                               ON u.user_id != ANY (m.manpower_ids)
                                                   AND (
                                                      (u.department_id IS NOT NULL AND u.department_id = m.department_id)
                                                          OR
                                                      (u.division_id IS NOT NULL AND u.division_id = m.division_id)
                                                      )
                                          JOIN total_activities ta
                                               ON m.year = ta.year
                                                   AND (
                                                      (ta.department_id = u.department_id AND u.department_id IS NOT NULL)
                                                          OR
                                                      (ta.division_id = u.division_id AND u.division_id IS NOT NULL)
                                                      )
                                 GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, m.step_status, ta.activities_count
                                 order by 1, u.email, m.step_status`);
  }
}
