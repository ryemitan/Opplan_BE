import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { IDbObjective } from '@modules/objective/interfaces/db-objective.interface';

export class ObjectiveEntity {
  id: number;
  name: string;
  hasAnOpPlan: boolean;
  tier: ObjectiveTierEntity;
  departments: ObjectiveDepartmentEntity[];
  divisions: ObjectiveDivisionEntity[];
  createdAt: Date;
  updatedAt: Date;

  constructor(data: {
    id: number;
    name: string;
    tier: ObjectiveTierEntity;
    hasAnOpPlan: boolean;
    departments: ObjectiveDepartmentEntity[];
    divisions: ObjectiveDivisionEntity[];
    createdAt: Date;
    updatedAt: Date;
  }) {
    this.id = data.id;
    this.name = data.name;
    this.tier = data.tier;
    this.hasAnOpPlan = data.hasAnOpPlan;
    this.departments = data.departments;
    this.divisions = data.divisions;
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
  }

  static fromDbObjective(dbObjective: IDbObjective): ObjectiveEntity {
    const { id, name, createdAt, updatedAt, tier, departments, divisions } =
      dbObjective;
    let hasAnOpPlan = false;

    const objectiveDepartments = departments.map((department) => {
      if (department.hasAnOpPlan) {
        hasAnOpPlan = true;
      }
      return new ObjectiveDepartmentEntity(department);
    });

    const objectiveDivisions = divisions.map((division) => {
      if (division.hasAnOpPlan) {
        hasAnOpPlan = true;
      }

      return new ObjectiveDepartmentEntity(division);
    });

    return new ObjectiveEntity({
      id,
      name,
      createdAt,
      updatedAt,
      hasAnOpPlan,
      tier: new ObjectiveTierEntity(tier),
      departments: objectiveDepartments,
      divisions: objectiveDivisions,
    });
  }
}

export class ObjectiveTierEntity {
  id: number;
  title: string;
  type: EAssessmentLevelType;

  constructor(data: { id: number; title: string; type: EAssessmentLevelType }) {
    this.id = data.id;
    this.title = data.title;
    this.type = data.type;
  }
}

export class ObjectiveDepartmentEntity {
  id: number;
  shortName: string;
  hasAnOpPlan: boolean;

  constructor(data: { id: number; shortName: string; hasAnOpPlan: boolean }) {
    this.id = data.id;
    this.shortName = data.shortName;
    this.hasAnOpPlan = data.hasAnOpPlan;
  }
}

export class ObjectiveDivisionEntity {
  id: number;
  shortName: string;
  hasAnOpPlan: boolean;

  constructor(data: { id: number; shortName: string; hasAnOpPlan: boolean }) {
    this.id = data.id;
    this.shortName = data.shortName;
    this.hasAnOpPlan = data.hasAnOpPlan;
  }
}
