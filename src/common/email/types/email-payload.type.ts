import { EmailTemplateType } from '@common/email/enums/email-template-type.enum';

export type TEmailPayload =
  | IOpIsReadyForReviewEmailPayload
  | IOpIsApprovedEmailPayload
  | IOpIsRejectedEmailPayload
  | IOpIsClearedEmailPayload
  | IOpIsReopenedEmailPayload
  | IResponseToFeedbackEmailPayload
  | ICommentDirectInteractionGroupedEmailPayload;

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

export interface ICommentDirectInteractionGroupedEmailPayload {
  type: EmailTemplateType.COMMENT_DIRECT_INTERACTION_GROUPED;
  data: {
    email_subject: string;
    heading_title: string;
    operational_plan_name: string;
    operational_plan_url: string;
    has_mentions: boolean;
    mentions: Array<{
      author_name: string;
      time_label: string;
      snippet: string;
      open_discussion_url: string;
    }>;
    has_replies_to_yours: boolean;
    replies_to_yours: Array<{
      your_author_name: string;
      your_time_label: string;
      your_snippet: string;
      reply_author_name: string;
      reply_time_label: string;
      reply_snippet: string;
      open_discussion_url: string;
    }>;
    has_thread_activity: boolean;
    thread_activity: Array<{
      parent_author_name: string;
      parent_time_label: string;
      parent_snippet: string;
      reply_author_name: string;
      reply_time_label: string;
      reply_snippet: string;
      open_discussion_url: string;
    }>;
    has_resolved: boolean;
    resolved: Array<{
      resolver_name: string;
      time_label: string;
      snippet: string;
      open_discussion_url: string;
    }>;
    has_reopened: boolean;
    reopened: Array<{
      actor_name: string;
      time_label: string;
      snippet: string;
      open_discussion_url: string;
    }>;
  };
}
