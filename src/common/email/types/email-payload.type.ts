import { EmailTemplateType } from '@common/email/enums/email-template-type.enum';

export type TEmailPayload =
  | IOpIsReadyForReviewEmailPayload
  | IOpIsApprovedEmailPayload
  | IOpIsRejectedEmailPayload
  | IOpIsReadyForExecutiveEmailPayload
  | IOpIsClearedEmailPayload;

export interface IOpIsReadyForReviewEmailPayload {
  type: EmailTemplateType.OP_IS_READY_FOR_REVIEW;
  data: {
    operationPlanName: string;
    operationalPlanUrl: string;
  };
}

export interface IOpIsApprovedEmailPayload {
  type: EmailTemplateType.OP_IS_APPROVED;
  data: {
    operationPlanName: string;
    approvedBy: string;
    operationalPlanUrl: string;
  };
}

export interface IOpIsRejectedEmailPayload {
  type: EmailTemplateType.OP_IS_REJECTED;
  data: {
    operationPlanName: string;
    approverFirstName: string;
    approverLastName: string;
    feedbackContent: string;
    operationalPlanUrl: string;
  };
}

export interface IOpIsReadyForExecutiveEmailPayload {
  type: EmailTemplateType.OP_IS_READY_FOR_EXECUTIVE;
  data: {
    operationPlanName: string;
    operationalPlanUrl: string;
  };
}

export interface IOpIsClearedEmailPayload {
  type: EmailTemplateType.OP_IS_CLEARED;
  data: {
    operationPlanName: string;
    operationalPlanUrl: string;
    approverFirstName: string;
    approverLastName: string;
  };
}
