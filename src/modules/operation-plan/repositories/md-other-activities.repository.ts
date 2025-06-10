import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { Sequelize } from 'sequelize-typescript';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';
import { MdOtherActivitiesModel } from '@common/database/models/md-other-activities.model';

@Injectable()
export class MdOtherActivitiesRepository extends PostgresAbstractRepository<MdOtherActivitiesModel> {
  constructor(
    @InjectModel(MdOtherActivitiesModel)
    private readonly _model: typeof MdOtherActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.md_other_activities(
        year,
        status,
        tier_1,
        tier_175,
        tier_2,
        tier_3,
        email,
        department_id,
        division_id,
        step_status,
        percentage,
        total_count,
        percentage_status
    )
                                 WITH div_users AS (
                                     SELECT DISTINCT
                                         u.user_id,
                                         ud.email,
                                         ud.division_id,
                                         ud.department_id
                                     FROM user_div_dep_assignment ud
                                              JOIN user_role_assignment u ON u.user_id = ud.user_id
                                     WHERE u.role = 'standard_user'
                                 ),
                                      main_data AS (
                                          SELECT * FROM dashboard_data
                                      ),
                                      tasks_exploded AS (
                                          SELECT
                                              m.id AS task_id,
                                              m.year,
                                              m.status,
                                              m.step_status,
                                              m.tier_1,
                                              m.tier_175,
                                              m.tier_2,
                                              m.tier_3,
                                              m.division_id AS task_division_id,
                                              m.department_id AS task_department_id,
                                              manpower_user_id
                                          FROM main_data m,
                                               UNNEST(m.manpower_ids) AS manpower_user_id
                                      ),
                                      joined_users AS (
                                          SELECT
                                              t.*,
                                              du.division_id AS user_division_id,
                                              du.department_id AS user_department_id,
                                              du.email
                                          FROM tasks_exploded t
                                                   LEFT JOIN div_users du ON du.user_id = t.manpower_user_id
                                      ),
                                      filtered AS (
                                          SELECT *
                                          FROM joined_users
                                          WHERE NOT (
                                              user_division_id IS NOT DISTINCT FROM task_division_id
                                                  OR
                                              user_department_id IS NOT DISTINCT FROM task_department_id
                                              )
                                      ),
                                      total_counts AS (
                                          SELECT
                                              division_id,
                                              year,
                                              COUNT(*) AS total_count
                                          FROM main_data
                                          GROUP BY 1, 2
                                      ),
                                      user_total_tasks AS (
                                          SELECT
                                              du.email,
                                              du.division_id,
                                              du.department_id,
                                              m.year,
                                              COUNT(DISTINCT m.id) AS user_tasks_total
                                          FROM main_data m
                                                   JOIN div_users du
                                                        ON m.division_id IS NOT DISTINCT FROM du.division_id
                                                            OR m.department_id IS NOT DISTINCT FROM du.department_id
                                          GROUP BY 1,2,3,4
                                      ),
                                      final AS (
                                          SELECT
                                              f.task_division_id AS division_id,
                                              f.task_department_id AS department_id,
                                              f.year,
                                              f.status,
                                              f.step_status,
                                              f.tier_1,
                                              f.tier_175,
                                              f.tier_2,
                                              f.tier_3,
                                              f.email,
                                              COUNT(DISTINCT f.task_id) AS activities_assigned_to_others
                                          FROM filtered f
                                          GROUP BY 1,2,3,4,5,6,7,8,9,10
                                      )
                                 SELECT
                                     f.year,
                                     f.status,
                                     f.tier_1,
                                     f.tier_175,
                                     f.tier_2,
                                     f.tier_3,
                                     f.email,
                                     f.department_id,
                                     f.division_id,
                                     CASE
                                         WHEN f.step_status = 'complete' THEN 'Other Subactivities Completed'
                                         ELSE 'Other Subactivities Assigned'
                                         END AS step_status,
                                     COALESCE(ut.user_tasks_total, 0) AS percentage,
                                     t.total_count,
                                     ROUND(
                                             100.0 * SUM(CASE
                                                             WHEN f.step_status = 'External Subactivities Completed' THEN f.activities_assigned_to_others
                                                             ELSE 0
                                                 END) OVER (PARTITION BY f.year, f.email)
                                                 / COALESCE(SUM(f.activities_assigned_to_others) OVER (PARTITION BY f.year, f.email), 0),
                                             2
                                     ) AS percentage_status
                                 FROM final f
                                          JOIN total_counts t
                                               ON f.division_id = t.division_id AND f.year = t.year
                                          LEFT JOIN user_total_tasks ut
                                                    ON f.email = ut.email AND f.year = ut.year
                                                        AND f.division_id IS NOT DISTINCT FROM ut.division_id
                                                        AND f.department_id IS NOT DISTINCT FROM ut.department_id
                                 ORDER BY f.division_id, f.year;`);
  }
}
