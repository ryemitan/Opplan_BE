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
    return this.sequelize.query(`insert into public.stu_table_info (tier_1,
                                                                    tier_175,
                                                                    tier_2,
                                                                    tier_3,
                                                                    year,
                                                                    email,
                                                                    description,
                                                                    target_date,
                                                                    department,
                                                                    overdue,
                                                                    rank) (with prefiltered_data as (select *
                                                                                                     from dashboard_data as d
                                                                                                     WHERE d.manpower_ids IS NOT NULL
                                                                                                       and d.target_date is not Null),
                                                                                main_data as (SELECT *
                                                                                              from prefiltered_data
                                                                                              where target_date < current_date),
                                                                                users_data AS (SELECT DISTINCT user_id,
                                                                                                               email,
                                                                                                               name,
                                                                                                               entity_id,
                                                                                                               entity_type,
                                                                                                               case
                                                                                                                   when entity_type = 'Department'
                                                                                                                       then entity_id
                                                                                                                   else null
                                                                                                                   end as department_id,
                                                                                                               case
                                                                                                                   when entity_type = 'Division'
                                                                                                                       then entity_id
                                                                                                                   else null
                                                                                                                   end as division_id
                                                                                               from user_role_assignment
                                                                                               WHERE role = 'standard_user'),
                                                                                internal_data AS (SELECT m.year,
                                                                                                         m.tier_1,
                                                                                                         m.tier_175,
                                                                                                         m.tier_2,
                                                                                                         m.tier_3,
                                                                                                         u.email,
                                                                                                         NULLIF(m.step_name, 'NA')                                       as description,
                                                                                                         NULLIF(target_date, date('1999-01-01'))                         as target_date,
                                                                                                         NULLIF(u.name, 'NA')                                            as department,
                                                                                                         ROW_NUMBER()
                                                                                                         OVER (PARTITION BY m.subactivity_id ORDER BY m.created_at DESC) AS rank
                                                                                                  FROM main_data m
                                                                                                           JOIN users_data u
                                                                                                                ON u.user_id = ANY (m.manpower_ids) and m.entity_id = u.entity_id),
                                                                                external_data as (select m.year,
                                                                                                         m.tier_1,
                                                                                                         m.tier_175,
                                                                                                         m.tier_2,
                                                                                                         m.tier_3,
                                                                                                         u.email,
                                                                                                         NULLIF(m.step_name, 'NA')                                       as description,
                                                                                                         NULLIF(target_date, date('1999-01-01'))                         as target_date,
                                                                                                         NULLIF(u.name, 'NA')                                            as department,
                                                                                                         ROW_NUMBER()
                                                                                                         OVER (PARTITION BY m.subactivity_id ORDER BY m.created_at DESC) AS rank
                                                                                                  from main_data m
                                                                                                           join users_data u on u.user_id = ANY (m.manpower_ids)
                                                                                                  where (
                                                                                                      NOT (
                                                                                                          u.division_id IS NOT DISTINCT FROM m.division_id
                                                                                                              OR
                                                                                                          u.department_id IS NOT DISTINCT FROM m.department_id
                                                                                                          )
                                                                                                      )
                                                                                                     or (
                                                                                                      (
                                                                                                          m.department_id IS NOT NULL AND m.department_id != u.department_id
                                                                                                          )
                                                                                                          OR
                                                                                                      (
                                                                                                          m.department_id IS NULL
                                                                                                              AND
                                                                                                          m.division_id IS NOT NULL
                                                                                                              AND
                                                                                                          m.division_id !=
                                                                                                          u.division_id
                                                                                                          )
                                                                                                      ))
                                                                           SELECT DISTINCT tier_1,
                                                                                           tier_175,
                                                                                           tier_2,
                                                                                           tier_3,
                                                                                           year,
                                                                                           email,
                                                                                           description,
                                                                                           target_date,
                                                                                           department,
                                                                                           'Internal' AS overdue,
                                                                                           rank
                                                                           FROM internal_data
                                                                           UNION ALL
                                                                           SELECT DISTINCT tier_1,
                                                                                           tier_175,
                                                                                           tier_2,
                                                                                           tier_3,
                                                                                           year,
                                                                                           email,
                                                                                           description,
                                                                                           target_date,
                                                                                           department,
                                                                                           'External' AS overdue,
                                                                                           rank
                                                                           FROM external_data)`);
  }
}
