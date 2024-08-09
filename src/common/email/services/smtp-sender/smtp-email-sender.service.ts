import * as nodemailer from 'nodemailer';
import { Injectable } from '@nestjs/common';
import { ISmtpEmailOptions } from '@common/email/interfaces/email-module-options.interface';
import { IEmailSender } from '@common/email/interfaces/email-sender.interface';
import { Transporter } from 'nodemailer';

@Injectable()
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
    subject: string,
    body: string,
  ): Promise<void> {
    await this.transporter.sendMail({
      from: this.options.senderEmail,
      to: receiverEmails.join(', '),
      subject,
      html: body,
    });
  }
}
