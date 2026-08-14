import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { ExTopInfoModel } from '@common/database/models/ex-top-info.model';

@Injectable()
export class ExTopInfoRepository extends PostgresAbstractRepository<ExTopInfoModel> {
  constructor(
    @InjectModel(ExTopInfoModel)
    private readonly _model: typeof ExTopInfoModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`
      insert into public.ex_top_info(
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
        cluster_id,
        department_name,
        division_name,
        subactivities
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
        COALESCE(m.division_id, dp."divisionId") as division_id,
        COALESCE(u.cluster_id, d."clusterId", dp."clusterId") as cluster_id,
        dp."shortName" as department_name,
        d."shortName" as division_name,
        count(*) as subactivities
      from main_data m
      left join department dp on dp.id = m.department_id
      left join division d on d.id = COALESCE(m.division_id, dp."divisionId")
      join cluster_structural_coverage u
        on (
          m.department_id = any(u.department_id)
          or COALESCE(m.division_id, dp."divisionId") = any(u.division_id)
        )
      group by 1,2,3,4,5,6,7,8,9,10,11,12,13
    `);
  }
}
