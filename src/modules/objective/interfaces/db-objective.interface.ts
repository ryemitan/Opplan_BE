import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';
import { ObjectiveBriefDto } from '../entities/objective.entity';
import { EObjectiveAssignmentEntityType } from '@common/enums/objective-enum';

export interface IDbObjective {
  id: number;
  name: string;
  isRetired?: boolean;
  hasAnOpPlan?: boolean;
  tier: {
    id: number;
    title: string;
    type: EAssessmentLevelType;
  };
  departments: {
    id: number;
    shortName: string;
    hasAnOpPlan: boolean;
    divisionId?: number;
  }[];
  divisions: {
    id: number;
    shortName: string;
    hasAnOpPlan: boolean;
  }[];
  objectivesToOperationPlans?: ObjectivesToOperationPlans[];
  createdAt: Date;
  updatedAt: Date;
  opTitles?: string[];
  parents?: ObjectiveBriefDto[];
  hasChildren?: boolean;
}

export interface ObjectivNameLookupPayload {
  name: string;
  /** The objective tier id the name is scoped to (any managed tier, AOP-6922). */
  entityAssessmentLevel: number;
  /**
   * The tier's hierarchy rung — decides how the uniqueness scope is built.
   * `CLUSTER` scopes by tier, the lower rungs scope by org entity.
   */
  rung: EObjectiveRung;
  /** Every objective tier id at the Cluster rung, for the Cluster-rung scope. */
  clusterRungTierIds?: number[];
  entityId?: number;
  entityType?: EObjectiveAssignmentEntityType;
  id?: number;
}

export type ObjectiveForObjectivesActivitiesHierarchy = Pick<
  IDbObjective,
  'id' | 'name'
> & {
  tierId: number;
  parentId: number | null;
};
