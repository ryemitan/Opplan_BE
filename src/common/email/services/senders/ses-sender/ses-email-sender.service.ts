import { SendEmailCommand, SESClient } from '@aws-sdk/client-ses';

import { Logger } from '@nestjs/common';
import { IEmailSender } from '@common/email/interfaces/email-sender.interface';
import { ISesEmailOptions } from '@common/email/interfaces/email-module-options.interface';

export class SesEmailSenderService implements IEmailSender {
  private readonly logger = new Logger(SesEmailSenderService.name);
  private readonly sesClient: SESClient;

  constructor(private options: ISesEmailOptions) {
    this.sesClient = new SESClient({ region: options.region });
  }

  async send(
    receiverEmails: string[],
    ccEmails: string[],
    subject: string,
    body: string,
  ): Promise<void> {
    const command = new SendEmailCommand({
      Destination: {
        ToAddresses: receiverEmails,
        CcAddresses: ccEmails,
      },
      Message: {
        Body: {
          Text: {
            Data: body,
          },
        },
        Subject: {
          Data: subject,
        },
      },
      Source: this.options.senderEmail,
    });

    await this.sesClient.send(command).catch((err) => {
      this.logger.error(err);
      throw new Error('Failed to send an email');
    });
  }
}
