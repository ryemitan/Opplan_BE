import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';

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
  }[];
  divisions: {
    id: number;
    shortName: string;
    hasAnOpPlan: boolean;
  }[];
  createdAt: Date;
  updatedAt: Date;
}
