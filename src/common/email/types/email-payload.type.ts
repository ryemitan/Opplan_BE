import { EmailTemplateType } from '@common/email/enums/email-template-type.enum';

export type TEmailPayload =
  | IOpIsReadyForReviewEmailPayload
  | IOpIsApprovedEmailPayload
  | IOpIsRejectedEmailPayload
  | IOpIsClearedEmailPayload
  | IOpIsReopenedEmailPayload
  | IResponseToFeedbackEmailPayload;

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
    feedbackContent: string;
    operationalPlanUrl: string;
    rejectedBy: string;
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

export interface IOpIsReopenedEmailPayload {
  type: EmailTemplateType.OP_IS_REOPENED;
  data: {
    linkToOp: string;
    reopenedBy: string;
    operationPlanName: string;
  };
}

export interface IResponseToFeedbackEmailPayload {
  type: EmailTemplateType.RESPONSE_TO_FEEDBACK;
  data: {
    response: string;
    linkToResponse: string;
    operationPlanName: string;
    feedbackCreatedAt: string;
  };
}
