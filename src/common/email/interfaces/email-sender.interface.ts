export interface IEmailSender {
  send(receiverEmails: string[], subject: string, body: string): Promise<void>;
}
