import { EOperationalPlanReviewStage } from '@modules/operational-plan-review/enums/operational-plan-review-stage.enum';

export interface IGetDocumentStatusInput {
  stage: EOperationalPlanReviewStage | null;
  isFinalReview: boolean;
}
