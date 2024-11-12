import { EOperationalPlanReviewStage } from '@modules/operational-plan-review/enums/operational-plan-review-stage.enum';

export interface INextStage {
  stage: EOperationalPlanReviewStage;
  isFinalReview: boolean;
}
