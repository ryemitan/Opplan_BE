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
      .query(`insert into public.stu_external_activities (
          year,
          tier_1,
          tier_175,
          tier_2,
          tier_3,
          email,
          step_status,
          total_count
      ) (
          WITH main_data AS (
              SELECT * FROM dashboard_data
          ), users_data AS (
              SELECT DISTINCT user_id, email, department_id, division_id
              FROM user_role_assignment_test
              WHERE role = 'standard_user'
          ), external_tasks AS (
              SELECT
                  m.id as subactivity_id,
                  m.year,
                  m.tier_1,
                  m.tier_175 ,
                  m.tier_2 ,
                  m.tier_3,
                  m.step_status,
                  u.email,
                  m.department_id,
                  m.division_id
              FROM main_data m
                       JOIN users_data u
                            ON u.user_id = ANY(m.manpower_ids) and (
                                m.department_id != ANY(u.department_id)
                                    or m.division_id != ANY(u.division_id)
                                )
          ), selected_units as(
              select
                  year,
                  email,
                  array_agg(DISTINCT department_id) as dep_ids,
                  array_agg(DISTINCT division_id) as div_ids
              from external_tasks
              group by 1,2
          ), total_count as (
              SELECT
                  m.year,
                  u.email,
                  u.dep_ids,
                  u.div_ids,
                  count(distinct m.id) as total_count
              FROM main_data m
                       JOIN selected_units u
                            ON (m.department_id = ANY(u.dep_ids)
                                or m.division_id = ANY(u.div_ids)
                                )
              group by 1,2,3,4
          )
          select
              i.year,
              i.tier_1,
              i.tier_175 ,
              i.tier_2 ,
              i.tier_3 ,
              i.email,
              CASE
                  WHEN i.step_status = 'complete' THEN 'External Subactivities Completed'
                  ELSE 'External Subactivities Assigned'
                  END AS step_status,
              t.total_count
          from external_tasks i
                   join total_count t on i.year = t.year
              and i.email = t.email
              and (
                                             i.department_id = any(t.dep_ids)
                                                 or i.division_id = any(t.div_ids)
                                             )
      )`);
  }
}
