import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { HdExternalActivityModel } from '@common/database/models/hd-external-activities.model';
import { HdItemsDataModel } from '@common/database/models/hd-items-data.model';

@Injectable()
export class HdItemsDataRepository extends PostgresAbstractRepository<HdItemsDataModel> {
  constructor(
    @InjectModel(HdItemsDataModel)
    private readonly _model: typeof HdItemsDataModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.hd_items_data(year,
                                                                  status,
                                                                  tier_1,
                                                                  tier_175,
                                                                  tier_2,
                                                                  tier_3,
                                                                  email,
                                                                  department_id,
                                                                  type,
                                                                  activities_status,
                                                                  percentage_status)
                                 with main_data as (select *
                                                    from dashboard_items_data
                                                    where department_id is not Null
                                                       or entity_type = 'Department'),
                                      users_data as (select distinct u.user_id, u.email, u.entity_id, u.entity_type
                                                     from user_role_assignment u
                                                     where u."role" in
                                                           ('department_administrator',
                                                            'head_of_department_or_management_unit',
                                                            'personal_assistant'
                                                               )
                                                       and u.entity_type_id = 1)
                                 SELECT m.year,
                                        m.status,
                                        m.tier_1,
                                        m.tier_175,
                                        m.tier_2,
                                        m.tier_3,
                                        u.email,
                                        m.department_id,
                                        m.type,
                                        case
                                            when m.object_status = 'complete'
                                                then 'Completed'
                                            else 'Total'
                                            end as activities_status,
                                        ROUND(
                                                100.0
                                                    / NULLIF(COUNT(*) OVER (PARTITION BY m.year, u.email, m.type), 0),
                                                4
                                        )       AS percentage_status
                                 from main_data m
                                          join users_data u on u.entity_id = m.department_id`);
  }
}
