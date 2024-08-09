export interface IEmailModuleOptions {
  serviceToUse: EmailServiceToUse;
  ses: ISesEmailOptions;
  smtp: ISmtpEmailOptions;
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

export enum EmailServiceToUse {
  SES = 'SES',
  SMTP = 'SMTP',
}
