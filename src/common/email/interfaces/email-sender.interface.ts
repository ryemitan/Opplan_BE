export interface IEmailSender {
  send(
    receiverEmails: string[],
    ccEmails: string[],
    subject: string,
    body: string,
  ): Promise<void>;
}
