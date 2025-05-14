import { Module } from '@nestjs/common';
import { SqsService } from '@modules/sqs/sqs.service';

@Module({
  providers: [SqsService],
  exports: [SqsService],
})
export class SqsModule {}
