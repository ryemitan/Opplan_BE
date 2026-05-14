export interface IEmailModuleOptions {
  serviceToUse: EmailServiceToUse;
  ses: ISesEmailOptions;
  smtp: ISmtpEmailOptions;
  emailTemplates: IEmailTemplatesOptions;
}

export interface ISesEmailOptions {
  region: string;
  senderEmail: string;
}

export interface ISmtpEmailOptions {
  server: string;
  port: number;
  username: string;
  password: string;
  senderEmail: string;
}

export interface IEmailTemplatesOptions {
  baseDirPath: string;
  templateFilesNames: IEmailTemplatePathsOptions;
}

export interface IEmailTemplatePathsOptions {
  opPlanIsReadyForReview: string;
  opPlanIsApproved: string;
  opPlanIsRejected: string;
  opIsCleared: string;
  opIsReopened: string;
  responseToFeedback: string;
  commentDirectInteractionGrouped: string;
}

export enum EmailServiceToUse {
  SES = 'SES',
  SMTP = 'SMTP',
}
