import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';

export interface IAssessmentLevelBaseResponse {
  id: number;
  type: EAssessmentLevelType;
  title: string;
}
