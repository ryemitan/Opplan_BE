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
                                                                        step_status)
                                 WITH main_data AS (SELECT d.id::uuid             as subactivity_id,
                                                           d.year,
                                                           d.status,
                                                           d.tier_1,
                                                           d.tier_175,
                                                           d.tier_2,
                                                           d.tier_3,
                                                           d.step_status,
                                                           unnest(d.manpower_ids) as user_id,
                                                           d.department_id
                                                    FROM dashboard_data d
                                                    where department_id is not null),
                                      users_data as (SELECT DISTINCT email                 as hd_email,
                                                                     unnest(department_id) AS department_id
                                                     FROM user_role_assignment
                                                     WHERE role IN (
                                                                    'department_administrator',
                                                                    'head_of_department_or_management_unit',
                                                                    'personal_assistant'
                                                         )),
                                      depart_users as (select ud.hd_email,
                                                              ud.department_id,
                                                              array_agg(u.user_id) as dep_user_ids
                                                       from users_data ud
                                                                join user_role_assignment u on ud.department_id = ANY (u.department_id)
                                                       where u.role = 'standard_user'
                                                       group by 1, 2
                                                       order by 2, 1),
                                      total_count as (SELECT m.year,
                                                             m.department_id,
                                                             count(distinct m.subactivity_id) as total_count
                                                      FROM main_data m
                                                               JOIN depart_users u
                                                                    ON m.department_id = u.department_id
                                                      group by 1, 2)
                                 SELECT distinct m.year,
                                                 m.status,
                                                 m.tier_1,
                                                 m.tier_175,
                                                 m.tier_2,
                                                 m.tier_3,
                                                 u.hd_email as email,
                                                 m.department_id,
                                                 t.total_count,
                                                 CASE
                                                     WHEN m.step_status = 'complete'
                                                         THEN 'Other Subactivities Completed'
                                                     ELSE 'Other Subactivities Assigned'
                                                     END    AS step_status
                                 FROM main_data m
                                          JOIN depart_users u
                                               ON m.department_id = u.department_id
                                                   and m.user_id != ALL (u.dep_user_ids)
                                          join total_count t on t.year = m.year
                                     and m.department_id = t.department_id`);
  }
}
