import { SendEmailCommand, SESClient } from '@aws-sdk/client-ses';

import { Logger } from '@nestjs/common';
import { IEmailSender } from '@common/email/interfaces/email-sender.interface';
import { ISesEmailOptions } from '@common/email/interfaces/email-module-options.interface';

function htmlEmailToPlainTextFallback(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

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
    const plainTextBody = htmlEmailToPlainTextFallback(body);

    const command = new SendEmailCommand({
      Destination: {
        ToAddresses: receiverEmails,
        CcAddresses: ccEmails,
      },
      Message: {
        Body: {
          Html: {
            Charset: 'UTF-8',
            Data: body,
          },
          Text: {
            Charset: 'UTF-8',
            Data: plainTextBody,
          },
        },
        Subject: {
          Charset: 'UTF-8',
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
