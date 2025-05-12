import { Injectable } from '@nestjs/common';
import {
  SQSClient,
  SendMessageCommand,
  SendMessageCommandInput,
} from '@aws-sdk/client-sqs';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { AWS_REGION } from '@common/constanst/constants';

@Injectable()
export class SqsService {
  private readonly sqs: SQSClient;
  constructor(private readonly logger: AppLogger) {
    this.sqs = new SQSClient({
      apiVersion: '2012-11-05',
      region: AWS_REGION,
    });
  }

  protected get logPrefix() {
    return `[${SqsService.name}]:`;
  }

  get client() {
    return this.sqs;
  }

  async sendMessage(message: string, queueUrl: string, groupId?: string) {
    try {
      const params: SendMessageCommandInput = {
        MessageBody: message,
        QueueUrl: queueUrl,
      };

      if (groupId) params.MessageGroupId = groupId;

      this.logger.log(`${this.logPrefix} Sending message...`, { params });

      const result = await this.sqs.send(new SendMessageCommand(params));

      this.logger.log(`${this.logPrefix} Sent message`, { result });

      return result;
    } catch (error) {
      this.logger.error(`${this.logPrefix} Error: ${error.message} ${error}`, {
        error,
      });

      throw error;
    }
  }


}
