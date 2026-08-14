import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { ExItemsDataModel } from '@common/database/models/ex-items-data.model';

@Injectable()
export class ExItemsDataRepository extends PostgresAbstractRepository<ExItemsDataModel> {
  constructor(
    @InjectModel(ExItemsDataModel)
    private readonly _model: typeof ExItemsDataModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`
      insert into public.ex_items_data(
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
        division_name,
        department_name,
        type,
        activities_status
      )
      with main_data as (
        select 
        *
        from dashboard_items_data
      )
      select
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
        u.cluster_id,
        d."shortName" as division_name,
        dp."shortName" as department_name,
        m.type,
        case 
          when m.object_status = 'complete'
            then 'Completed'
          else 'Total'
        end as activities_status
      from main_data m
      join cluster_structural_coverage u 
        on (m.department_id = any(u.department_id) or m.division_id = any(u.division_id))
      left join division d on d.id = m.division_id
      left join department dp on dp.id = m.department_id
      group by m.object_id, 1,2,3,4,5,6,7,8,9,10,11,12,13,14,15
    `);
  }
}
