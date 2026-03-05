import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { MdObjectiveModel } from '@common/database/models/md-objectives.model';

@Injectable()
export class MdObjectiveRepository extends PostgresAbstractRepository<MdObjectiveModel> {
  constructor(
    @InjectModel(MdObjectiveModel)
    private readonly _model: typeof MdObjectiveModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`
      insert into public.md_objectives(
        year,
        status,
        email,
        department_id,
        division_id,
        child_objective_name,
        child_objective_tier,
        child_objective_key_activities_count,
        child_objective_initiatives_count,
        child_objective_programmes_count,
        child_objective_activities_count,
        child_objective_projects
      )
      with main_data as (
        select 
          *
        from dashboard_objective_data
      )
      SELECT 
        m.year,
        m.status,
        u.email,
        m.department_id,
        m.division_id,
        m.child_objective_name,
        al.title as child_objective_tier,
        m.child_objective_key_activities_count,
        m.child_objective_initiatives_count,
        m.child_objective_programmes_count,
        m.child_objective_activities_count,
        m.child_objective_projects
      from main_data m
      join user_div_dep_assignment u 
        on (m.department_id = any(u.department_id) or m.division_id = u.division_id)
      join assessment_level al on al.id = m.child_objective_tier
    `);
  }
}
