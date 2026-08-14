import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuTableInfoModel } from '@common/database/models/stu-table-info.model';
import { Sequelize } from 'sequelize-typescript';

@Injectable()
export class StuTableInfoRepository extends PostgresAbstractRepository<StuTableInfoModel> {
  constructor(
    @InjectModel(StuTableInfoModel)
    private readonly _model: typeof StuTableInfoModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.stu_table_info (year,
                                                                    tier_1,
                                                                    tier_25,
                                                                    tier_2,
                                                                    tier_3,
                                                                    tier_id,
                                                                    email,
                                                                    description,
                                                                    target_date,
                                                                    department,
                                                                    overdue) (with prefiltered_data as (select *
                                                                                                        from dashboard_data as d
                                                                                                        WHERE d.manpower_ids IS NOT NULL
                                                                                                          and d.target_date is not null
                                                                                                          and d.step_status != 'complete'),
                                                                                   main_data as (SELECT *
                                                                                                 from prefiltered_data
                                                                                                 where target_date < current_date),
                                                                                   users_data
                                                                                       AS (SELECT DISTINCT user_id, email, department_id, division_id
                                                                                           FROM user_role_assignment
                                                                                           WHERE role = 'standard_user'),
                                                                                   internal_data AS (SELECT m.year,
                                                                                                            m.tier_1,
                                                                                                            m.tier_25,
                                                                                                            m.tier_2,
                                                                                                            m.tier_3,
                                                                                                            m.tier_id,
                                                                                                            u.email,
                                                                                                            case
                                                                                                                when m.division_id is not null
                                                                                                                    then dv."shortName"
                                                                                                                else dp."shortName"
                                                                                                                end                                 as name,
                                                                                                            NULLIF(m.step_name, 'NA')               as description,
                                                                                                            NULLIF(target_date, date('1999-01-01')) as target_date
                                                                                                     FROM main_data m
                                                                                                              left join department dp on dp.id = m.department_id
                                                                                                              left join division dv on dv.id = m.division_id
                                                                                                              JOIN users_data u
                                                                                                                   ON u.user_id = ANY
                                                                                                                      (m.manpower_ids) and
                                                                                                                      (
                                                                                                                          m.department_id = ANY
                                                                                                                          (u.department_id)
                                                                                                                              or
                                                                                                                          m.division_id = ANY
                                                                                                                          (u.division_id)
                                                                                                                          )),
                                                                                   external_data as (SELECT m.year,
                                                                                                            m.tier_1,
                                                                                                            m.tier_25,
                                                                                                            m.tier_2,
                                                                                                            m.tier_3,
                                                                                                            m.tier_id,
                                                                                                            u.email,
                                                                                                            case
                                                                                                                when m.division_id is not null
                                                                                                                    then dv."shortName"
                                                                                                                else dp."shortName"
                                                                                                                end                                 as name,
                                                                                                            m.division_id,
                                                                                                            NULLIF(m.step_name, 'NA')               as description,
                                                                                                            NULLIF(target_date, date('1999-01-01')) as target_date
                                                                                                     FROM main_data m
                                                                                                              left join department dp on dp.id = m.department_id
                                                                                                              left join division dv on dv.id = m.division_id
                                                                                                              JOIN users_data u
                                                                                                                   ON u.user_id = ANY
                                                                                                                      (m.manpower_ids) and
                                                                                                                      (
                                                                                                                          m.department_id != ANY
                                                                                                                          (u.department_id)
                                                                                                                              or
                                                                                                                          m.division_id != ANY
                                                                                                                          (u.division_id)
                                                                                                                          ))
                                                                              SELECT DISTINCT year,
                                                                                              tier_1,
                                                                                              tier_25,
                                                                                              tier_2,
                                                                                              tier_3,
                                                                                              tier_id,
                                                                                              email,
                                                                                              description,
                                                                                              target_date,
                                                                                              name,
                                                                                              'Internal' AS overdue
                                                                              FROM internal_data
                                                                              UNION ALL
                                                                              SELECT DISTINCT year,
                                                                                              tier_1,
                                                                                              tier_25,
                                                                                              tier_2,
                                                                                              tier_3,
                                                                                              tier_id,
                                                                                              email,
                                                                                              description,
                                                                                              target_date,
                                                                                              name,
                                                                                              'External' AS overdue
                                                                              FROM external_data)`);
  }
}
