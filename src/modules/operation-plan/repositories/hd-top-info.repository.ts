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
                                                                tier_25,
                                                                tier_2,
                                                                tier_3,
                                                                tier_id,
                                                                department_id,
                                                                email,
                                                                "Name",
                                                                "Job Title",
                                                                activities)
                                 with main_data as (SELECT *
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
                                                              u.user_id,
                                                              u.full_name      as "Name",
                                                              u.job_title_name as "Job Title"
                                                       from users_data ud
                                                                join user_role_assignment u on ud.department_id = ANY (u.department_id)
                                                       where u.role = 'standard_user'
                                                       order by 2, 1)
                                 SELECT m.year               as "Year",
                                        m.status,
                                        m.tier_1,
                                        m.tier_25,
                                        m.tier_2,
                                        m.tier_3,
                                        m.tier_id,
                                        m.department_id,
                                        u.hd_email           as email,
                                        u."Name",
                                        u."Job Title",
                                        count(DISTINCT m.id) as activities
                                 from main_data m
                                          JOIN depart_users u ON u.user_id = ANY (m.manpower_ids)
                                     and m.department_id = u.department_id
                                 group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11`);
  }
}
