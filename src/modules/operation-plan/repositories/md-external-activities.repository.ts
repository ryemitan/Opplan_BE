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
                                                                           percentage,
                                                                           total_count,
                                                                           step_status,
                                                                           percentage_status)
                                 WITH main_data AS (select *
                                                    FROM dashboard_data d),
                                      users_data AS (select distinct u.user_id,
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
                                      part_1 as (select m.year,
                                                        m.status,
                                                        m.tier_1,
                                                        m.tier_175,
                                                        m.tier_2,
                                                        m.tier_3,
                                                        u.email,
                                                        u.division_id   as division_id,
                                                        u.department_id as department_id,
                                                        CASE
                                                            WHEN m.step_status = 'complete'
                                                                THEN 'External Subactivities Completed'
                                                            ELSE 'External Subactivities Assigned'
                                                            END         AS step_status,
                                                        COUNT(*)        AS activities_count
                                                 from main_data m
                                                          join users_data u on u.user_id = any (m.manpower_ids)
                                                     and
                                                                               (m.department_id != u.department_id or m.division_id != u.division_id)
                                                 group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10),
                                      part_2 as (select year,
                                                        division_id,
                                                        department_id,
                                                        sum(activities_count) AS total_count
                                                 from part_1
                                                 group by 1, 2, 3)
                                 select distinct p1.year,
                                                 p1.status,
                                                 p1.tier_1,
                                                 p1.tier_175,
                                                 p1.tier_2,
                                                 p1.tier_3,
                                                 p1.email,
                                                 p1.department_id,
                                                 p1.division_id,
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
                                          join part_2 p2
                                               ON p1.department_id = p2.department_id
                                                   and p1.division_id = p2.division_id
                                                   and p1.year = p2.year`);
  }
}
