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
                                                                tier_25,
                                                                tier_2,
                                                                tier_3,
                                                                tier_id,
                                                                email,
                                                                division_id,
                                                                department_id,
                                                                "Name",
                                                                "Job Title",
                                                                subactivities)
                                 with main_data as (select *
                                                    from dashboard_data),
                                      users_data as (select email                 as md_email,
                                                            division_id,
                                                            unnest(department_id) AS department_id
                                                     from user_div_dep_assignment),
                                      div_users as (select ud.md_email,
                                                           ud.division_id,
                                                           unnest(u.department_id) as department_id,
                                                           u.user_id,
                                                           u.full_name             as "Name",
                                                           u.job_title_name        as "Job Title"
                                                    from users_data ud
                                                             join user_role_assignment u on
                                                        ud.division_id = any (u.division_id) or
                                                        ud.department_id = ANY (u.department_id)
                                                    where u.role = 'standard_user'
                                                    order by 2, 1)
                                 SELECT m.year     as "Year",
                                        m.status,
                                        m.tier_1,
                                        m.tier_25,
                                        m.tier_2,
                                        m.tier_3,
                                        m.tier_id,
                                        u.md_email as email,
                                        u.division_id,
                                        case
                                            when m.department_id is not null
                                                then u.department_id
                                            end    as department_id,
                                        u."Name",
                                        u."Job Title",
                                        count(*)   as subactivities
                                 from main_data m
                                          join div_users u on u.user_id = any (manpower_ids) and
                                                              (u.department_id = m.department_id or u.division_id = m.division_id)
                                 group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12`);
  }
}
