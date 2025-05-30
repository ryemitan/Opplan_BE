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
                                                                           tier_175,
                                                                           tier_2,
                                                                           tier_3,
                                                                           email,
                                                                           department_id,
                                                                           total_count,
                                                                           percentage,
                                                                           step_status,
                                                                           percentage_status)
                                 WITH main_data AS (select *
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
                                      part_1 as (SELECT m.year,
                                                        m.status,
                                                        m.tier_1,
                                                        m.tier_175,
                                                        m.tier_2,
                                                        m.tier_3,
                                                        u.email,
                                                        u.entity_id as department_id,
                                                        CASE
                                                            WHEN m.step_status = 'complete'
                                                                THEN 'External Subactivities Completed'
                                                            ELSE 'External Subactivities Assigned'
                                                            END     AS step_status,
                                                        COUNT(*)    AS activities_count
                                                 FROM main_data m
                                                          JOIN depart_users u ON u.user_id = ANY (m.manpower_ids)
                                                     and u.entity_id != m.department_id
                                                 GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9),
                                      part_2 as (select p.year,
                                                        p.department_id,
                                                        sum(activities_count) as total_count
                                                 from part_1 p
                                                 group by 1, 2)
                                 select distinct p1.year,
                                                 p1.status,
                                                 p1.tier_1,
                                                 p1.tier_175,
                                                 p1.tier_2,
                                                 p1.tier_3,
                                                 p1.email,
                                                 p1.department_id,
                                                 ROUND(
                                                         (COALESCE(p1.activities_count, 0) * 100.0) /
                                                         COALESCE(p2.total_count, 0),
                                                         2
                                                 )                           AS percentage,
                                                 COALESCE(p2.total_count, 0) AS total_count,
                                                 p1.step_status,
                                                 ROUND(
                                                         (COALESCE(p1.activities_count, 0) * 100.0) /
                                                         COALESCE(SUM(p1.activities_count)
                                                                  OVER (PARTITION BY p1.year, p1.email), 0),
                                                         2
                                                 )                           AS percentage_status
                                 FROM part_1 p1
                                          JOIN part_2 p2
                                               ON p1.department_id = p2.department_id
                                                   and p1.year = p2.year;`);
  }
}
