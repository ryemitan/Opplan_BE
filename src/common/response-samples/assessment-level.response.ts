import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';
import { ObjectiveAuthoringTierEntity } from '@modules/assessment-level/entities/objective-authoring-tier.entity';

export const assessmentLevelBase: ObjectiveAuthoringTierEntity = {
  id: 6,
  type: EAssessmentLevelType.OBJECTIVE,
  title: 'Tier 2',
  rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
  organizationalLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
};

export const getAssessmentLevelListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: ObjectiveAuthoringTierEntity[];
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
