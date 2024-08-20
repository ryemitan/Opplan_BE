import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { IDbObjective } from '@modules/objective/interfaces/db-objective.interface';

export class ObjectiveEntity {
  id: number;
  name: string;
  tier: ObjectiveTierEntity;
  departments: ObjectiveDepartmentEntity[];
  divisions: ObjectiveDivisionEntity[];
  createdAt: Date;
  updatedAt: Date;

  constructor(data: {
    id: number;
    name: string;
    tier: ObjectiveTierEntity;
    departments: ObjectiveDepartmentEntity[];
    divisions: ObjectiveDivisionEntity[];
    createdAt: Date;
    updatedAt: Date;
  }) {
    this.id = data.id;
    this.name = data.name;
    this.tier = data.tier;
    this.departments = data.departments;
    this.divisions = data.divisions;
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
  }

  static fromDbObjective(dbObjective: IDbObjective): ObjectiveEntity {
    const { id, name, createdAt, updatedAt, tier, departments, divisions } =
      dbObjective;

    return new ObjectiveEntity({
      id,
      name,
      createdAt,
      updatedAt,
      tier: new ObjectiveTierEntity(tier),
      departments: departments.map(
        (department) => new ObjectiveDepartmentEntity(department),
      ),
      divisions: divisions.map(
        (division) => new ObjectiveDepartmentEntity(division),
      ),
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
