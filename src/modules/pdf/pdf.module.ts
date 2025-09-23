import { Module } from '@nestjs/common';
import { PdfService } from '@modules/pdf/pdf.service';
import { PdfController } from '@modules/pdf/pdf.controller';
import { FileModule } from '@modules/file/file.module';
import { UserModule } from '@modules/user/user.module';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OperationPlan,
  OperationPlanSchema,
} from '@common/database/schemas/operation-plan.schema';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { SqsModule } from '@modules/sqs/sqs.module';

@Module({
  imports: [
    FileModule,
    UserModule,
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
    ]),
    SqsModule,
  ],
  providers: [PdfService, OperationPlanRepository],
  controllers: [PdfController],
  exports: [PdfService, PdfService],
})
export class PdfModule {}
