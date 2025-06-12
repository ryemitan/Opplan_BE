import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { Sequelize } from 'sequelize-typescript';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';
import { MdOtherActivitiesModel } from '@common/database/models/md-other-activities.model';
import { MdTotalActivitiesModel } from '@common/database/models/md-total-activities.model';
import { MdTableInfoModel } from '@common/database/models/md-table-info.model';
import { MdTopInfoModel } from '@common/database/models/md-top-info.model';

@Injectable()
export class MdTopInfoRepository extends PostgresAbstractRepository<MdTopInfoModel> {
  constructor(
    @InjectModel(MdTopInfoModel)
    private readonly _model: typeof MdTopInfoModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.md_top_info("Year",
                                                                status,
                                                                tier_1,
                                                                tier_175,
                                                                tier_2,
                                                                tier_3,
                                                                email,
                                                                division_id,
                                                                department_id,
                                                                "Name",
                                                                "Job Title",
                                                                subactivities)
                                 with main_data as (select *
                                                    from dashboard_data),
                                      users_data AS (select distinct u.user_id,
                                                                     ud.email,
                                                                     u.full_name      as "Name",
                                                                     u.job_title_name as "Job Title",
                                                                     case
                                                                         when u.entity_type = 'Department'
                                                                             then u.entity_id
                                                                         else null
                                                                         end          as department_id,
                                                                     case
                                                                         when u.entity_type = 'Division'
                                                                             then u.entity_id
                                                                         else null
                                                                         end          as division_id
                                                     from user_role_assignment u
                                                              join (select distinct u.user_id, u.email, u.department_id, u.division_id
                                                                    from user_div_dep_assignment u) ud
                                                                   on (ud.division_id = u.entity_id and u.entity_type = 'Division')
                                                                       or
                                                                      (ud.department_id = u.entity_id and u.entity_type = 'Department')
                                                     WHERE u.role = 'standard_user')
                                 SELECT m.year   as "Year",
                                        m.status,
                                        m.tier_1,
                                        m.tier_175,
                                        m.tier_2,
                                        m.tier_3,
                                        u.email,
                                        u.division_id,
                                        u.department_id,
                                        u."Name",
                                        u."Job Title",
                                        count(*) as "Subactivities"
                                 from main_data m
                                          join users_data u
                                               on (u.department_id = m.department_id or u.division_id = m.division_id)
                                 group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11`);
  }
}
