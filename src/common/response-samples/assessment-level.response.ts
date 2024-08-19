import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { IAssessmentLevelBaseResponse } from '@common/interfaces/assessment-level.interface';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';

export const assessmentLevelBase: IAssessmentLevelBaseResponse = {
  id: 1,
  type: EAssessmentLevelType.OP,
  title: 'Tier 1',
};

export const getAssessmentLevelListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: IAssessmentLevelBaseResponse[];
    };
  };
} = {
  status: 200,
  description: 'Get assessment levels list',
  schema: {
    example: {
      count: 1,
      rows: [assessmentLevelBase],
    },
  },
};
