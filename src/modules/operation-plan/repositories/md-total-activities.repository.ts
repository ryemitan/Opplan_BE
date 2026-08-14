import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { Sequelize } from 'sequelize-typescript';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';
import { MdOtherActivitiesModel } from '@common/database/models/md-other-activities.model';
import { MdTotalActivitiesModel } from '@common/database/models/md-total-activities.model';

@Injectable()
export class MdTotalActivitiesRepository extends PostgresAbstractRepository<MdTotalActivitiesModel> {
  constructor(
    @InjectModel(MdTotalActivitiesModel)
    private readonly _model: typeof MdTotalActivitiesModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`insert into public.md_total_activities(
        year,
        status,
        tier_1,
        tier_25,
        tier_2,
        tier_3,
        tier_id,
        email,
        department_id,
        division_id,
        step_status
    )
                                 with main_data as (
                                     select
                                         *
                                     from dashboard_data
                                 )
                                 SELECT
                                     m.year,
                                     m.status,
                                     m.tier_1,
                                     m.tier_25,
                                     m.tier_2,
                                     m.tier_3,
                                     m.tier_id,
                                     u.email,
                                     m.department_id,
                                     m.division_id,
                                     case
                                         when m.step_status = 'complete'
                                             then 'Total Subactivities Completed'
                                         else 'Total Subactivities Assigned'
                                         end as step_status
                                 from main_data m
                                          join user_div_dep_assignment u
                                               on (m.department_id = any(u.department_id) or m.division_id = u.division_id)`);
  }
}
