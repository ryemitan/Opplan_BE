import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Sequelize } from 'sequelize-typescript';
import { HdObjectiveModel } from '@common/database/models/hd-objectives.model';

@Injectable()
export class HdObjectiveRepository extends PostgresAbstractRepository<HdObjectiveModel> {
  constructor(
    @InjectModel(HdObjectiveModel)
    private readonly _model: typeof HdObjectiveModel,
    private readonly sequelize: Sequelize,
  ) {
    super(_model);
  }

  async clearCollection() {
    return this._model.truncate();
  }

  async fillData() {
    return this.sequelize.query(`
      insert into public.hd_objectives(
        year,
        status,
        email,
        department_id,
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
        where department_id is not Null or entity_type = 'Department'
      ),
      users_data as (
        SELECT DISTINCT email, department_id
        FROM user_role_assignment
        WHERE role in 
          ('department_administrator', 
            'head_of_department_or_management_unit', 
            'personal_assistant'
          )
      )

      SELECT 
        m.year,
        m.status,
        u.email,
        m.department_id,
        m.child_objective_name,
        al.title as child_objective_tier,
        m.child_objective_key_activities_count,
        m.child_objective_initiatives_count,
        m.child_objective_programmes_count,
        m.child_objective_activities_count,
        m.child_objective_projects
      from main_data m
      join users_data u on m.department_id = any(u.department_id)
      join assessment_level al on al.id = m.child_objective_tier
    `);
  }
}
