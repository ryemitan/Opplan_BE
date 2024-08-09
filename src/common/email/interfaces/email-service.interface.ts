import { TEmailPayload } from '@common/email/types/email-payload.type';

export interface IEmailService {
  sendEmail(
    recipientEmail: string,
    payload: TEmailPayload,
    customSubject?: string,
  ): Promise<boolean>;
}
