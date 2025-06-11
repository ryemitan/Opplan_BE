import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { HdExternalActivityModel } from '@common/database/models/hd-external-activities.model';
import { HdItemsDataModel } from '@common/database/models/hd-items-data.model';
import { HdOtherActivitiesModel } from '@common/database/models/hd-other-activities.model';

@Injectable()
export class HdOtherActivitiesRepository extends PostgresAbstractRepository<HdOtherActivitiesModel> {
  constructor(
    @InjectModel(HdOtherActivitiesModel)
    private readonly _model: typeof HdOtherActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.hd_other_activities("year",
                                                                        status,
                                                                        tier_1,
                                                                        tier_175,
                                                                        tier_2,
                                                                        tier_3,
                                                                        email,
                                                                        department_id,
                                                                        total_count,
                                                                        percentage,
                                                                        step_status,
                                                                        percentage_status)
                                 with main_data as (select *
                                                    from dashboard_data
                                                    where department_id is not Null
                                                       or entity_type = 'Department'),
                                      users_data as (select distinct u.user_id, u.email, u.entity_id, u.entity_type
                                                     from user_role_assignment u
                                                     where u."role" in
                                                           ('department_administrator',
                                                            'head_of_department_or_management_unit',
                                                            'personal_assistant'
                                                               )
                                                       and u.entity_type_id = 1),
                                      depart_users as (select distinct u.user_id, u.email, ud.entity_id
                                                       from user_role_assignment u
                                                                join users_data ud on ud.entity_id = u.entity_id
                                                           and u.entity_type = ud.entity_type
                                                       WHERE u.role = 'standard_user'),
                                      total_activities AS (SELECT m.year,
                                                                  m.department_id,
                                                                  COUNT(distinct m.id) AS activities_count
                                                           FROM main_data m
                                                                    JOIN depart_users u ON u.entity_id = m.department_id
                                                           GROUP BY 1, 2)
                                 SELECT m.year,
                                        m.status,
                                        m.tier_1,
                                        m.tier_175,
                                        m.tier_2,
                                        m.tier_3,
                                        u.email,
                                        u.entity_id         as department_id,
                                        ta.activities_count AS total_count,
                                        CASE
                                            WHEN SUM(ta.activities_count) OVER (PARTITION BY m.year) = 0
                                                THEN 0
                                            ELSE
                                                (NULLIF(SUM(COUNT(DISTINCT m.id))
                                                        OVER (PARTITION BY m.year, u.entity_id, u.email), 0) * 100.00)
                                                    / SUM(ta.activities_count) OVER (PARTITION BY m.year, u.entity_id)
                                            END             AS percentage,
                                        CASE
                                            WHEN m.step_status = 'complete'
                                                THEN 'Other Subactivities Completed'
                                            ELSE 'Other Subactivities Assigned'
                                            END             AS step_status,
                                        ROUND(
                                                100.0
                                                    / NULLIF(COUNT(*) OVER (PARTITION BY m.year, u.email), 0),
                                                4
                                        )                   AS percentage_status
                                 FROM main_data m
                                          JOIN users_data u
                                               ON u.entity_id = m.department_id AND u.user_id != ANY (m.manpower_ids)
                                          JOIN total_activities ta ON m.year = ta.year
                                     and ta.department_id = u.entity_id
                                 GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, m.step_status, ta.activities_count, u.entity_id
                                 order by 1, u.email, m.step_status`);
  }
}
