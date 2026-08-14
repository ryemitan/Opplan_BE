import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { ExGeneralMetricsModel } from '@common/database/models/ex-general-metrics.model';

@Injectable()
export class ExGeneralMetricsRepository extends PostgresAbstractRepository<ExGeneralMetricsModel> {
  constructor(
    @InjectModel(ExGeneralMetricsModel)
    private readonly _model: typeof ExGeneralMetricsModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`
      insert into public.ex_general_metrics(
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
        workdays,
        timeline,
        total_expenses
      )
      with main_data as (
        select 
          *
        from dashboard_data
      ), working_days as (
        SELECT 
          y.year,
          COUNT(*) AS workdays
        FROM (
          select distinct year
        from dashboard_data
        ) as y
        CROSS JOIN LATERAL generate_series(
          make_date(y.year, 1, 1),
          make_date(y.year, 12, 31),
          interval '1 day'
        ) AS d(day)
        WHERE EXTRACT(ISODOW FROM d.day) < 6
        GROUP BY y.year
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
        w.workdays,
        m.timeline,
        m.total_expenses
      from main_data m
      join working_days w on w.year = m.year
      left join department dp on dp.id = m.department_id
      left join division d on d.id = COALESCE(m.division_id, dp."divisionId")
      join cluster_structural_coverage u
        on (
          m.department_id = any(u.department_id)
          or COALESCE(m.division_id, dp."divisionId") = any(u.division_id)
        )
    `);
  }
}
