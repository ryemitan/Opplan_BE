import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { IDbObjective } from '@modules/objective/interfaces/db-objective.interface';
import { PickType } from '@nestjs/swagger';
import {
  EMPTY_OBJECTIVE_OP_USAGE_FLAGS,
  TObjectiveOpUsageFlags,
} from '@modules/objective/helpers/objective-op-usage.helper';
import { ObjectiveOpUsageEntity } from '@modules/objective/entities/objective-op-usage.entity';

export class ObjectiveEntity {
  id: number;
  name: string;
  isRetired: boolean;
  hasAnOpPlan: boolean;
  opUsage: ObjectiveOpUsageEntity;
  tier: ObjectiveTierEntity;
  departments: ObjectiveDepartmentEntity[];
  divisions: ObjectiveDivisionEntity[];
  parents: ObjectiveBriefDto[];
  hasChildren?: boolean;
  createdAt: Date;
  updatedAt: Date;

  constructor(data: {
    id: number;
    name: string;
    isRetired: boolean;
    tier: ObjectiveTierEntity;
    hasAnOpPlan: boolean;
    opUsage: TObjectiveOpUsageFlags;
    departments: ObjectiveDepartmentEntity[];
    divisions: ObjectiveDivisionEntity[];
    parents: ObjectiveBriefDto[];
    hasChildren?: boolean;
    createdAt: Date;
    updatedAt: Date;
  }) {
    this.id = data.id;
    this.name = data.name;
    this.isRetired = data.isRetired;
    this.tier = data.tier;
    this.hasAnOpPlan = data.hasAnOpPlan;
    this.opUsage = new ObjectiveOpUsageEntity(data.opUsage);
    this.departments = data.departments;
    this.divisions = data.divisions;
    this.parents = data.parents;
    this.hasChildren = data.hasChildren;
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
  }

  static fromDbObjective(
    dbObjective: IDbObjective,
    opUsage: TObjectiveOpUsageFlags = EMPTY_OBJECTIVE_OP_USAGE_FLAGS,
  ): ObjectiveEntity {
    const {
      id,
      name,
      isRetired,
      createdAt,
      updatedAt,
      tier,
      departments,
      divisions,
      objectivesToOperationPlans,
      parents,
    } = dbObjective;

    const hasChildren = (dbObjective as any).get
      ? (dbObjective as any).get('hasChildren')
      : (dbObjective as any).hasChildren;

    const hasAnOpPlan = !!(
      objectivesToOperationPlans && objectivesToOperationPlans.length
    );

    const objectiveDepartments = departments.map((department) => {
      return new ObjectiveDepartmentEntity(department);
    });

    const objectiveDivisions = divisions.map((division) => {
      return new ObjectiveDepartmentEntity(division);
    });

    return new ObjectiveEntity({
      id,
      name,
      isRetired: isRetired ?? false,
      createdAt,
      updatedAt,
      hasAnOpPlan,
      opUsage,
      tier: new ObjectiveTierEntity(tier),
      departments: objectiveDepartments,
      divisions: objectiveDivisions,
      parents,
      hasChildren: hasChildren ?? false,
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
  divisionId?: number;

  constructor(data: {
    id: number;
    shortName: string;
    hasAnOpPlan: boolean;
    divisionId?: number;
  }) {
    this.id = data.id;
    this.shortName = data.shortName;
    this.hasAnOpPlan = data.hasAnOpPlan;
    this.divisionId = data.divisionId;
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

export class ObjectiveEdgeEntity {
  parentId: number;
  childId: number;

  constructor(data: { parentId: number; childId: number }) {
    this.parentId = data.parentId;
    this.childId = data.childId;
  }
}

export class ObjectiveBriefDto extends PickType(ObjectiveEntity, [
  'id',
  'name',
] as const) {
  constructor(data: { id: number; name: string }) {
    super();
    this.id = data.id;
    this.name = data.name;
  }
  static fromDbObjective(dbObjective: IDbObjective): ObjectiveBriefDto {
    return new ObjectiveBriefDto({
      id: dbObjective.id,
      name: dbObjective.name,
    });
  }
}
