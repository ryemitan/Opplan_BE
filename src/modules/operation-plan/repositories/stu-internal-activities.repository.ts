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
                                                                             tier_25,
                                                                             tier_2,
                                                                             tier_3,
                                                                             tier_id,
                                                                             email,
                                                                             step_status,
                                                                             total_count)
                                 WITH main_data AS (SELECT id,
                                                           year,
                                                           tier_1,
                                                           tier_25,
                                                           tier_2,
                                                           tier_3,
                                                           tier_id,
                                                           step_status,
                                                           manpower_ids,
                                                           department_id,
                                                           case
                                                               when department_id is null
                                                                   then division_id
                                                               else null
                                                               end as division_id
                                                    FROM dashboard_data),
                                      users_data AS (SELECT DISTINCT user_id, email, department_id, division_id
                                                     FROM user_role_assignment
                                                     WHERE role = 'standard_user'),
                                      internal_tasks AS (SELECT m.id as subactivity_id,
                                                                m.year,
                                                                m.tier_1,
                                                                m.tier_25,
                                                                m.tier_2,
                                                                m.tier_3,
                                                                m.tier_id,
                                                                m.step_status,
                                                                u.email,
                                                                u.department_id,
                                                                u.division_id
                                                         FROM main_data m
                                                                  JOIN users_data u
                                                                       ON u.user_id = ANY (m.manpower_ids)
                                                                           AND (m.department_id = ANY (u.department_id)
                                                                               or m.division_id = ANY (u.division_id)
                                                                              )),
                                      total_count as (SELECT m.year,
                                                             m.department_id,
                                                             m.division_id,
                                                             count(distinct m.id) as total_count
                                                      FROM main_data m
                                                               JOIN users_data u
                                                                    ON (m.department_id = ANY (u.department_id)
                                                                        or m.division_id = ANY (u.division_id)
                                                                        )
                                                      group by 1, 2, 3)
                                 select i.year,
                                        i.tier_1,
                                        i.tier_25,
                                        i.tier_2,
                                        i.tier_3,
                                        i.tier_id,
                                        i.email,
                                        CASE
                                            WHEN i.step_status = 'complete' THEN 'Internal Subactivities Completed'
                                            ELSE 'Internal Subactivities Assigned'
                                            END AS step_status,
                                        t.total_count
                                 from internal_tasks i
                                          join total_count t on i.year = t.year and (
                                     t.department_id = any (i.department_id)
                                         or
                                     t.division_id = any (i.division_id)
                                     )`);
  }
}
