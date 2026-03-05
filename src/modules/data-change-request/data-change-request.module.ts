import { Module } from '@nestjs/common';
import { DataChangeRequestRepository } from './data-change-request.repository';
import { MongooseModule } from '@nestjs/mongoose';
import {
  DataChangeRequest,
  DataChangeRequestSchema,
} from '@common/database/schemas/data-change-request.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: DataChangeRequest.name,
        schema: DataChangeRequestSchema,
      },
    ]),
  ],
  providers: [DataChangeRequestRepository],
  exports: [DataChangeRequestRepository],
})
export class DataChangeRequestModule {}
