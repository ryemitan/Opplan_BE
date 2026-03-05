import * as nodemailer from 'nodemailer';
import { ISmtpEmailOptions } from '@common/email/interfaces/email-module-options.interface';
import { IEmailSender } from '@common/email/interfaces/email-sender.interface';
import { Transporter } from 'nodemailer';

export class SmtpEmailSenderService implements IEmailSender {
  private transporter: Transporter;

  constructor(private options: ISmtpEmailOptions) {
    const { server, port, username, password } = options;

    this.transporter = nodemailer.createTransport({
      host: server,
      port: port,
      secure: true,
      auth: {
        user: username,
        pass: password,
      },
    });
  }

  async send(
    receiverEmails: string[],
    ccEmails: string[],
    subject: string,
    body: string,
  ): Promise<void> {
    await this.transporter.sendMail({
      from: this.options.senderEmail,
      to: receiverEmails.join(', '),
      cc: ccEmails.join(', '),
      subject,
      html: body,
    });
  }
}
