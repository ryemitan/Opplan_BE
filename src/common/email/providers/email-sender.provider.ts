import { Provider } from '@nestjs/common/interfaces';
import { IEmailSender } from '@common/email/interfaces/email-sender.interface';

export const EMAIL_SENDER = Symbol('EMAIL_SENDER');

export function getEmailSenderProvider(
  emailService: IEmailSender,
): Provider<IEmailSender> {
  return {
    provide: EMAIL_SENDER,
    useValue: emailService,
  };
}
