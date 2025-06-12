import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { HdExternalActivityModel } from '@common/database/models/hd-external-activities.model';
import { HdItemsDataModel } from '@common/database/models/hd-items-data.model';
import { HdOtherActivitiesModel } from '@common/database/models/hd-other-activities.model';
import { HdTopInfoModel } from '@common/database/models/hd-top-info.model';

@Injectable()
export class HdTopInfoRepository extends PostgresAbstractRepository<HdTopInfoModel> {
  constructor(
    @InjectModel(HdTopInfoModel)
    private readonly _model: typeof HdTopInfoModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.hd_top_info("Year",
                                                                status,
                                                                tier_1,
                                                                tier_175,
                                                                tier_2,
                                                                tier_3,
                                                                department_id,
                                                                email,
                                                                "Name",
                                                                "Job Title",
                                                                activities)
                                 with main_data as (SELECT *
                                                    from dashboard_data
                                                    where (department_id is not Null or entity_type = 'Department')),
                                      users_data as (select distinct u.user_id,
                                                                     u.email,
                                                                     u.entity_id,
                                                                     u.entity_type,
                                                                     u.name as department_name
                                                     from user_role_assignment u
                                                     where u."role" in
                                                           ('department_administrator',
                                                            'head_of_department_or_management_unit',
                                                            'personal_assistant'
                                                               )
                                                       and u.entity_type_id = 1),
                                      depart_users as (select distinct u.user_id,
                                                                       u.email,
                                                                       ud.entity_id,
                                                                       ud.department_name,
                                                                       u.full_name      as "Name",
                                                                       u.job_title_name as "Job Title"
                                                       from user_role_assignment u
                                                                join users_data ud on ud.entity_id = u.entity_id
                                                           and u.entity_type = ud.entity_type
                                                       WHERE u.role = 'standard_user')
                                 SELECT m.year                           as "Year",
                                        m.status,
                                        m.tier_1,
                                        m.tier_175,
                                        m.tier_2,
                                        m.tier_3,
                                        m.department_id,
                                        u.email,
                                        u."Name",
                                        u."Job Title",
                                        count(DISTINCT m.subactivity_id) as "Activities"
                                 from main_data m
                                          JOIN depart_users u ON u.user_id = ANY (m.manpower_ids)
                                 group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10`);
  }
}
