import {
  EAssessmentLevelIdObjective,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';
import { ObjectiveBriefDto } from '../entities/objective.entity';

export interface IDbObjective {
  id: number;
  name: string;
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
  entityAssessmentLevel: EAssessmentLevelIdObjective;
  entityId?: number;
  id?: number;
}

export type ObjectiveForObjectivesActivitiesHierarchy = Pick<
  IDbObjective,
  'id' | 'name'
> & {
  tierId: number;
  parentId: number | null;
};
